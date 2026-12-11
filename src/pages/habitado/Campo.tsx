import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Building2, CheckCircle2, CloudOff, Minus, Plus, RefreshCw, Search, Send, Trash2 } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api, mensagemErro } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  APARELHOS_OS, ATIVIDADES, BOCAS, MATERIAIS, MOTIVOS_AUSENCIA, OS_VAZIA, PERGUNTAS_RISCO, SATISFACAO, uuid,
  type ChaveMidia, type DadosOS, type PacoteCampo, type Resposta, type Unidade,
} from '@/lib/habitado/adequacao';
import { enviarFila, gravarPacote, gravarRascunho, lerFila, lerPacote, lerRascunho, porNaFila, type ItemFila } from '@/lib/habitado/offline';
import { CampoFoto, PadDesenho } from './componentesCampo';

// ---------------------------------------------------------------- estado

interface Rascunho {
  id: string;
  o: string;
  bloco: string;
  u: string;
  d: DadosOS;
  midias: Partial<Record<ChaveMidia, string>>;
  passo: number;
}

const agoraLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const novo = (): Rascunho => ({ id: uuid(), o: '', bloco: '', u: '', d: { ...OS_VAZIA(), inicio: agoraLocal() }, midias: {}, passo: 0 });

type Passo = 'local' | 'ausencia' | 'seguranca' | 'atividades' | 'materiais' | 'aparelhos' | 'estanq' | 'desenho' | 'cliente' | 'assinaturas' | 'conferir';
const TITULO: Record<Passo, string> = {
  local: 'Local da obra',
  ausencia: 'Visita sem execução',
  seguranca: 'Segurança antes de começar',
  atividades: 'O que você fez hoje?',
  materiais: 'Materiais usados',
  aparelhos: 'Aparelhos do cliente',
  estanq: 'Teste de estanqueidade',
  desenho: 'Desenho da instalação',
  cliente: 'Cliente',
  assinaturas: 'Assinaturas',
  conferir: 'Conferir e enviar',
};

function passosDe(r: Rascunho): Passo[] {
  if (r.d.executada === false) return ['local', 'ausencia', 'conferir'];
  if (r.d.executada === true) return ['local', 'seguranca', 'atividades', 'materiais', 'aparelhos', ...(r.d.tipoGas === 'Central' ? (['estanq'] as Passo[]) : []), 'desenho', 'cliente', 'assinaturas', 'conferir'];
  return ['local', 'conferir'];
}

/** Campos obrigatórios que faltam em cada etapa: chave do campo → texto. */
function faltas(p: Passo, r: Rascunho): Record<string, string> {
  const f: Record<string, string> = {};
  const d = r.d;
  if (p === 'local') {
    if (!r.o) f.obra = 'Escolha a obra';
    if (!r.u) f.unidade = 'Escolha o apartamento';
    if (!d.tipoGas) f.tipoGas = 'Tipo de gás';
    if (d.executada === null) f.executada = 'Foi possível fazer o serviço?';
  }
  if (p === 'ausencia') {
    if (!d.motivo) f.motivo = 'Motivo';
    if (!r.midias.porta) f.porta = 'Foto da porta ou do número do apartamento';
  }
  if (p === 'seguranca') PERGUNTAS_RISCO.forEach((q) => { if (!d.risco[q.k]) f['risco.' + q.k] = q.r; });
  if (p === 'atividades' && !d.atividades.length) f.atividades = 'Marque ao menos 1 atividade';
  if (p === 'estanq') {
    if (!d.estanq.p1) f['estanq.p1'] = 'Pressão da 1ª medição';
    if (!d.estanq.resultado) f['estanq.resultado'] = 'Resultado do teste';
  }
  if (p === 'cliente') {
    if (!d.clienteNome.trim()) f.clienteNome = 'Nome do cliente';
    if (!r.midias.assCliente) f.assCliente = 'Assinatura do cliente';
  }
  if (p === 'assinaturas') {
    if (!r.midias.assInstalador) f.assInstalador = 'Sua assinatura';
    if (d.supUnigas && !d.supUnigasNome) f.supUnigasNome = 'Nome do supervisor Unigás';
    if (d.supUnigas && !r.midias.assSupUnigas) f.assSupUnigas = 'Assinatura do supervisor Unigás';
    if (d.supComgas && !d.supComgasNome.trim()) f.supComgasNome = 'Nome do supervisor Comgás';
    if (d.supComgas && !r.midias.assSupComgas) f.assSupComgas = 'Assinatura do supervisor Comgás';
  }
  return f;
}

// ---------------------------------------------------------------- peças grandes (letra 19–20 px, botões ≥ 60 px)

function Pergunta({ titulo, erro, children }: { titulo: ReactNode; erro?: boolean; children: ReactNode }) {
  return (
    <div className={cn('rounded-2xl p-1', erro && 'bg-danger/[0.06] ring-2 ring-danger')} data-erro={erro || undefined}>
      <p className={cn('mb-2 text-[19px] font-semibold leading-snug', erro && 'text-danger')}>{titulo}</p>
      {children}
    </div>
  );
}

function Opcoes<T extends string>({ valor, opcoes, onChange, colunas = 3 }: { valor: T | '' | null | undefined; opcoes: { v: T; r: string }[]; onChange: (v: T) => void; colunas?: number }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0,1fr))` }}>
      {opcoes.map((o) => (
        <button key={o.v} type="button" onClick={() => onChange(o.v)} className={cn('min-h-[60px] rounded-2xl border-2 px-2 text-[19px] font-semibold transition-colors', valor === o.v ? 'border-brand bg-brand text-white' : 'border-line bg-card active:bg-elevated')}>
          {o.r}
        </button>
      ))}
    </div>
  );
}

const SIM_NAO = [{ v: 'SIM' as const, r: 'Sim' }, { v: 'NAO' as const, r: 'Não' }];

function Texto({ valor, onChange, placeholder, erro, linhas, tipo = 'text' }: { valor: string; onChange: (v: string) => void; placeholder?: string; erro?: boolean; linhas?: number; tipo?: string }) {
  const cls = cn('w-full rounded-2xl border-2 bg-card px-4 text-[19px] outline-none focus:border-brand', erro ? 'border-danger' : 'border-line');
  return linhas ? (
    <textarea rows={linhas} value={valor} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn(cls, 'py-3')} />
  ) : (
    <input type={tipo} value={valor} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn(cls, 'min-h-[60px]')} inputMode={tipo === 'number' ? 'decimal' : undefined} />
  );
}

// ---------------------------------------------------------------- página

export default function Campo() {
  useTitulo('OS de campo');
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const uid = usuario?.id ?? 'anon';
  const [pacote, setPacote] = useState<PacoteCampo | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroPacote, setErroPacote] = useState<string | null>(null);
  const [fila, setFila] = useState<ItemFila[]>([]);
  const [r, setR] = useState<Rascunho | null>(null);
  const [tentou, setTentou] = useState<Record<string, boolean>>({});
  const [fim, setFim] = useState<{ tipo: 'os' | 'visita'; enviado: boolean } | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const topo = useRef<HTMLDivElement>(null);

  const atualizarFila = useCallback(async () => setFila(await lerFila(uid)), [uid]);
  const baixar = useCallback(async () => {
    setCarregando(true);
    setErroPacote(null);
    try {
      const p = await api<PacoteCampo>('habCampo');
      setPacote(p);
      await gravarPacote(uid, p);
    } catch (e) {
      const salvo = await lerPacote(uid);
      if (salvo) setPacote(salvo);
      setErroPacote(salvo ? 'Sem conexão: usando a lista de obras guardada no aparelho.' : mensagemErro(e));
    } finally {
      setCarregando(false);
    }
  }, [uid]);
  const sincronizar = useCallback(async () => {
    const r = await enviarFila(uid);
    await atualizarFila();
    if (r.enviados) {
      qc.invalidateQueries({ queryKey: ['habApto'] });
      qc.invalidateQueries({ queryKey: ['hab'] });
    }
  }, [uid, atualizarFila, qc]);

  useEffect(() => {
    (async () => {
      const salvo = await lerPacote(uid);
      if (salvo) setPacote(salvo);
      const rs = await lerRascunho<Rascunho>(uid);
      if (rs) setR(rs);
      await atualizarFila();
      baixar();
      sincronizar();
    })();
    const on = () => { setOnline(true); sincronizar(); };
    const off = () => setOnline(false);
    const f = () => atualizarFila();
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    window.addEventListener('unigas:fila', f);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      window.removeEventListener('unigas:fila', f);
    };
  }, [uid, baixar, sincronizar, atualizarFila]);

  // salva no aparelho a cada alteração
  useEffect(() => {
    if (r) gravarRascunho(uid, r);
  }, [r, uid]);

  const muda = (fn: (x: Rascunho) => Rascunho) => setR((x) => (x ? fn(x) : x));
  const d = (p: Partial<DadosOS>) => muda((x) => ({ ...x, d: { ...x.d, ...p } }));
  const midia = (k: ChaveMidia, v: string | undefined) => muda((x) => ({ ...x, midias: { ...x.midias, [k]: v } }));

  const passos = r ? passosDe(r) : [];
  const passo = r ? passos[Math.min(r.passo, passos.length - 1)] : 'local';
  const falt = r ? faltas(passo, r) : {};
  const mostrarErro = !!tentou[passo];
  const err = (k: string) => mostrarErro && !!falt[k];
  const irPara = (i: number) => {
    muda((x) => ({ ...x, passo: i }));
    topo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.scrollTo({ top: 0 });
  };
  const avancar = () => {
    if (!r) return;
    if (Object.keys(falt).length) {
      setTentou((t) => ({ ...t, [passo]: true }));
      setTimeout(() => document.querySelector('[data-erro]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      return;
    }
    const prox = r.passo + 1;
    if (passos[prox] === 'conferir' && !r.d.fim) d({ fim: agoraLocal() });
    irPara(prox);
  };

  const unidade = (id: string): Unidade | undefined => pacote?.unidades.find((x) => x.id === id);
  const obra = pacote?.obras.find((x) => x.o === r?.o);

  const enviar = async () => {
    if (!r || !usuario) return;
    const tudo = passos.filter((p) => p !== 'conferir').flatMap((p) => Object.values(faltas(p, r)));
    if (tudo.length) return;
    const un = unidade(r.u);
    const item: ItemFila = {
      visita: { id: r.id, o: r.o, u: r.u, executada: !!r.d.executada, motivo: r.d.executada ? '' : r.d.motivo, inicio: r.d.inicio, fim: r.d.fim || agoraLocal(), dados: { ...r.d, instaladorNome: usuario.nome } },
      midias: Object.fromEntries(Object.entries(r.midias).filter(([, v]) => v)) as Partial<Record<ChaveMidia, string>>,
      rotulo: `${obra?.nome ?? ''} · Bloco ${un?.bloco ?? ''} · ${un?.unidade ?? ''}`,
      criadoEm: new Date().toISOString(),
    };
    await porNaFila(uid, item);
    await gravarRascunho(uid, undefined);
    const tipo = r.d.executada ? 'os' : 'visita';
    setR(null);
    setTentou({});
    const res = await enviarFila(uid);
    await atualizarFila();
    if (res.enviados) {
      qc.invalidateQueries({ queryKey: ['habApto'] });
      qc.invalidateQueries({ queryKey: ['hab'] });
    }
    setFim({ tipo, enviado: !res.semRede && !(await lerFila(uid)).some((x) => x.visita.id === item.visita.id) });
    baixar();
  };

  // ------------------------------------------------ tela inicial
  if (!r)
    return (
      <div className="mx-auto max-w-xl text-[19px]">
        <h1 className="mb-1 text-[28px] font-bold tracking-tight">OS de campo</h1>
        <p className="mb-5 text-[16px] text-muted">Olá, {usuario?.nome}. Adequação por apartamento ou visita sem execução.</p>
        {fim && (
          <div className="mb-5 rounded-2xl border-2 border-success/40 bg-success/10 p-5 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-12 w-12 text-success" />
            <p className="text-[22px] font-bold">{fim.tipo === 'os' ? 'OS enviada' : 'Visita registrada'}</p>
            {!fim.enviado && <p className="mt-1 text-[16px] text-muted">Sem sinal agora: ficou guardada no celular e será enviada sozinha quando a internet voltar.</p>}
          </div>
        )}
        {!online && (
          <p className="mb-4 flex items-center gap-2 rounded-2xl bg-warning/15 p-4 text-[16px]"><CloudOff className="h-5 w-5 text-warning" /> Sem internet. Você pode preencher normalmente: tudo fica guardado no celular.</p>
        )}
        {fila.length > 0 && (
          <div className="mb-4 rounded-2xl border border-warning/40 bg-warning/10 p-4">
            <p className="text-[17px] font-semibold">{fila.length} {fila.length === 1 ? 'OS aguardando envio' : 'OS aguardando envio'}</p>
            <ul className="mt-1 space-y-1 text-[14px] text-muted">
              {fila.map((x) => (
                <li key={x.visita.id}>{x.rotulo}{x.erro && <span className="block text-danger">Não aceita: {x.erro}</span>}</li>
              ))}
            </ul>
            <button className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-fg text-[17px] font-semibold text-card" onClick={sincronizar}>
              <Send className="h-5 w-5" /> Enviar agora
            </button>
          </div>
        )}
        <button
          className="flex min-h-[72px] w-full items-center justify-center gap-3 rounded-2xl bg-brand text-[21px] font-bold text-white shadow-lg active:scale-[0.99] disabled:opacity-50"
          disabled={!pacote?.obras.length}
          onClick={() => { setFim(null); setR(novo()); }}
        >
          <Plus className="h-6 w-6" /> Nova OS
        </button>
        <div className="mt-4 flex items-center justify-between gap-3 text-[14px] text-muted">
          <span>{carregando ? 'Atualizando a lista de obras…' : pacote ? `${pacote.obras.length} obras com apartamentos · lista de ${new Date(pacote.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}</span>
          <button className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2" onClick={baixar}><RefreshCw className="h-4 w-4" /> Atualizar</button>
        </div>
        {erroPacote && <p className="mt-2 text-[14px] text-warning">{erroPacote}</p>}
        {pacote && !pacote.obras.length && !carregando && <p className="mt-4 rounded-2xl bg-elevated p-4 text-[16px]">Nenhuma obra com apartamentos cadastrados para você. Peça ao escritório para cadastrar os apartamentos da obra.</p>}
        <p className="mt-6 text-[13px] text-muted">Antes de descer para um subsolo sem sinal, abra esta tela com internet para guardar a lista de obras no celular.</p>
      </div>
    );

  // ------------------------------------------------ assistente
  const un = unidade(r.u);
  const unidadesObra = (pacote?.unidades ?? []).filter((x) => x.o === r.o);
  const blocos = [...new Set(unidadesObra.map((x) => x.bloco))];
  const blocoAtual = r.bloco || (blocos.length === 1 ? blocos[0] : '');
  const nFalta = Object.keys(falt).length;

  return (
    <div className="mx-auto max-w-xl text-[19px]" ref={topo}>
      <div className="mb-4 pb-1">
        <div className="flex items-center justify-between text-[15px] text-muted">
          <span>Etapa {Math.min(r.passo, passos.length - 1) + 1} de {passos.length}</span>
          <button className="flex items-center gap-1 rounded-lg px-2 py-1 text-[14px]" onClick={async () => { if (window.confirm('Descartar esta OS? O que foi preenchido será perdido.')) { await gravarRascunho(uid, undefined); setR(null); setTentou({}); } }}>
            <Trash2 className="h-4 w-4" /> Descartar
          </button>
        </div>
        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--vg-track)]">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((Math.min(r.passo, passos.length - 1) + 1) / passos.length) * 100}%` }} />
        </div>
        <h1 className="mt-3 text-[25px] font-bold leading-tight">{TITULO[passo]}</h1>
        {un && passo !== 'local' && <p className="text-[15px] text-muted">{obra?.condominio || obra?.nome} · Bloco {un.bloco} · Apto {un.unidade}</p>}
      </div>

      {mostrarErro && nFalta > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl bg-danger p-4 text-[17px] font-semibold text-white">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /> {nFalta === 1 ? 'Falta 1 resposta. Ela está marcada em vermelho.' : `Faltam ${nFalta} respostas. Elas estão marcadas em vermelho.`}
        </div>
      )}

      <div className="space-y-6">
        {passo === 'local' && (
          <>
            <Pergunta titulo="Obra" erro={err('obra')}>
              <div className="space-y-2">
                {pacote?.obras.map((o) => (
                  <button key={o.o} type="button" onClick={() => muda((x) => ({ ...x, o: o.o, bloco: '', u: '' }))} className={cn('flex min-h-[64px] w-full items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left', r.o === o.o ? 'border-brand bg-brand/[0.07]' : 'border-line bg-card')}>
                    <Building2 className="h-6 w-6 shrink-0 text-brand" />
                    <span className="min-w-0">
                      <span className="block truncate text-[18px] font-semibold">{o.condominio || o.nome}</span>
                      <span className="block truncate text-[14px] text-muted">{o.endereco} · {o.cidade}</span>
                    </span>
                  </button>
                ))}
              </div>
            </Pergunta>
            {r.o && blocos.length > 1 && (
              <Pergunta titulo="Bloco" erro={err('unidade') && !blocoAtual}>
                <Opcoes valor={blocoAtual} opcoes={blocos.map((b) => ({ v: b, r: b }))} onChange={(b) => muda((x) => ({ ...x, bloco: b, u: '' }))} colunas={Math.min(3, blocos.length)} />
              </Pergunta>
            )}
            {r.o && blocoAtual && (
              <Pergunta titulo="Apartamento" erro={err('unidade')}>
                <div className="space-y-2">
                  {[...new Set(unidadesObra.filter((x) => x.bloco === blocoAtual).sort((a, b) => b.ordemAndar - a.ordemAndar).map((x) => x.andar))].map((andar) => (
                    <div key={andar}>
                      <p className="mb-1 text-[14px] text-muted">{andar}</p>
                      <div className="grid grid-cols-3 gap-2">
                        {unidadesObra.filter((x) => x.bloco === blocoAtual && x.andar === andar).sort((a, b) => a.ordem - b.ordem).map((x) => {
                          const s = pacote?.situacao[x.id];
                          return (
                            <button key={x.id} type="button" onClick={() => muda((y) => ({ ...y, bloco: blocoAtual, u: x.id }))} className={cn('min-h-[64px] rounded-2xl border-2 px-1 text-center', r.u === x.id ? 'border-brand bg-brand text-white' : 'border-line bg-card')}>
                              <span className="block text-[19px] font-bold leading-tight">{x.unidade}</span>
                              <span className={cn('block text-[12px]', r.u === x.id ? 'text-white/85' : s?.s === 'FEITA' ? 'text-success' : s?.s === 'AUSENCIA' ? 'text-warning' : 'text-muted')}>{s?.texto ?? 'Pendente'}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </Pergunta>
            )}
            <Pergunta titulo="Tipo de gás" erro={err('tipoGas')}>
              <Opcoes valor={r.d.tipoGas} opcoes={[{ v: 'P13', r: 'P13' }, { v: 'Central', r: 'Central' }]} onChange={(v) => d({ tipoGas: v })} colunas={2} />
            </Pergunta>
            <Pergunta titulo="Foi possível fazer o serviço?" erro={err('executada')}>
              <Opcoes valor={r.d.executada === null ? '' : r.d.executada ? 'SIM' : 'NAO'} opcoes={SIM_NAO} onChange={(v) => d({ executada: v === 'SIM' })} colunas={2} />
            </Pergunta>
            <Pergunta titulo="Início">
              <Texto tipo="datetime-local" valor={r.d.inicio} onChange={(v) => d({ inicio: v })} />
              <p className="mt-1 text-[14px] text-muted">Preenchido sozinho. Corrija só se precisar.</p>
            </Pergunta>
          </>
        )}

        {passo === 'ausencia' && (
          <>
            <Pergunta titulo="Por que não foi possível?" erro={err('motivo')}>
              <div className="grid gap-2">
                {MOTIVOS_AUSENCIA.map((m) => (
                  <button key={m} type="button" onClick={() => d({ motivo: m })} className={cn('min-h-[60px] rounded-2xl border-2 px-4 text-left text-[19px] font-semibold', r.d.motivo === m ? 'border-brand bg-brand text-white' : 'border-line bg-card')}>{m}</button>
                ))}
              </div>
            </Pergunta>
            <Pergunta titulo="Detalhes (se quiser)">
              <Texto linhas={3} valor={r.d.detalhes} onChange={(v) => d({ detalhes: v })} placeholder="Ex.: porteiro informou que o morador viaja até sexta" />
            </Pergunta>
            <Pergunta titulo="Foto da porta ou do número do apartamento" erro={err('porta')}>
              <CampoFoto valor={r.midias.porta} onChange={(v) => midia('porta', v)} rotulo="Tirar foto" erro={err('porta')} />
            </Pergunta>
          </>
        )}

        {passo === 'seguranca' &&
          PERGUNTAS_RISCO.map((q) => (
            <Pergunta key={q.k} titulo={q.r} erro={err('risco.' + q.k)}>
              <Opcoes<Resposta> valor={r.d.risco[q.k]} opcoes={[{ v: 'SIM', r: 'Sim' }, { v: 'NAO', r: 'Não' }, { v: 'NA', r: 'Não se aplica' }]} onChange={(v) => d({ risco: { ...r.d.risco, [q.k]: v } })} />
            </Pergunta>
          ))}

        {passo === 'atividades' && (
          <Pergunta titulo="Marque tudo o que você fez" erro={err('atividades')}>
            <div className="space-y-2">
              {ATIVIDADES.map((a) => {
                const on = r.d.atividades.includes(a);
                return (
                  <button key={a} type="button" onClick={() => d({ atividades: on ? r.d.atividades.filter((x) => x !== a) : [...r.d.atividades, a] })} className={cn('flex min-h-[60px] w-full items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left text-[18px]', on ? 'border-brand bg-brand/[0.08] font-semibold' : 'border-line bg-card')}>
                    <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2', on ? 'border-brand bg-brand text-white' : 'border-line')}>{on && '✓'}</span>
                    {a}
                  </button>
                );
              })}
            </div>
          </Pergunta>
        )}

        {passo === 'materiais' && <PassoMateriais r={r} d={d} />}
        {passo === 'aparelhos' && <PassoAparelhos r={r} d={d} />}

        {passo === 'estanq' && (
          <>
            <Pergunta titulo="Unidade do manômetro">
              <Opcoes valor={r.d.estanq.unidade} opcoes={[{ v: 'mmca', r: 'mmca' }, { v: 'bar', r: 'bar' }]} onChange={(v) => d({ estanq: { ...r.d.estanq, unidade: v } })} colunas={2} />
            </Pergunta>
            {([1, 2] as const).map((n) => (
              <Pergunta key={n} titulo={`${n}ª medição`} erro={n === 1 && err('estanq.p1')}>
                <div className="space-y-2">
                  <Texto tipo="number" valor={r.d.estanq[`p${n}`]} onChange={(v) => d({ estanq: { ...r.d.estanq, [`p${n}`]: v } })} placeholder={`Pressão${n === 1 ? ' (obrigatória)' : ''}`} erro={n === 1 && err('estanq.p1')} />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[14px] text-muted">Hora início<Texto tipo="time" valor={r.d.estanq[`i${n}`]} onChange={(v) => d({ estanq: { ...r.d.estanq, [`i${n}`]: v } })} /></label>
                    <label className="text-[14px] text-muted">Hora fim<Texto tipo="time" valor={r.d.estanq[`f${n}`]} onChange={(v) => d({ estanq: { ...r.d.estanq, [`f${n}`]: v } })} /></label>
                  </div>
                </div>
              </Pergunta>
            ))}
            <Pergunta titulo="Resultado" erro={err('estanq.resultado')}>
              <Opcoes valor={r.d.estanq.resultado} opcoes={[{ v: 'Aprovado', r: 'Aprovado' }, { v: 'Reprovado', r: 'Reprovado' }]} onChange={(v) => d({ estanq: { ...r.d.estanq, resultado: v } })} colunas={2} />
            </Pergunta>
            <Pergunta titulo="Nº do manômetro (patrimônio)">
              <Texto valor={r.d.estanq.manometro} onChange={(v) => d({ estanq: { ...r.d.estanq, manometro: v } })} />
            </Pergunta>
          </>
        )}

        {passo === 'desenho' && (
          <>
            <Opcoes valor={r.d.isometricoModo} opcoes={[{ v: 'foto', r: 'Foto do papel' }, { v: 'desenho', r: 'Desenhar na tela' }]} onChange={(v) => d({ isometricoModo: v })} colunas={2} />
            {r.d.isometricoModo === 'foto' ? (
              <CampoFoto valor={r.midias.isometrico} onChange={(v) => midia('isometrico', v)} rotulo="Fotografar o desenho" />
            ) : (
              <PadDesenho key="iso" valor={r.midias.isometrico} onChange={(v) => midia('isometrico', v)} rotulo="Desenhe aqui" altura={380} desfazer />
            )}
          </>
        )}

        {passo === 'cliente' && (
          <>
            <Pergunta titulo="O cliente ficou satisfeito?">
              <Opcoes valor={r.d.satisfacao} opcoes={SATISFACAO.map((s) => ({ v: s, r: s }))} onChange={(v) => d({ satisfacao: v })} colunas={2} />
            </Pergunta>
            <Pergunta titulo="Nome do cliente" erro={err('clienteNome')}>
              <Texto valor={r.d.clienteNome} onChange={(v) => d({ clienteNome: v })} erro={err('clienteNome')} />
            </Pergunta>
            <Pergunta titulo="Assinatura do cliente" erro={err('assCliente')}>
              <PadDesenho key="cli" valor={r.midias.assCliente} onChange={(v) => midia('assCliente', v)} erro={err('assCliente')} />
            </Pergunta>
            <Pergunta titulo="Comentário do cliente (se quiser)">
              <Texto linhas={2} valor={r.d.clienteComentario} onChange={(v) => d({ clienteComentario: v })} />
            </Pergunta>
          </>
        )}

        {passo === 'assinaturas' && (
          <>
            <Pergunta titulo="Instalador">
              <p className="rounded-2xl bg-elevated px-4 py-4 text-[19px] font-semibold">{usuario?.nome}</p>
            </Pergunta>
            <Pergunta titulo="Sua assinatura" erro={err('assInstalador')}>
              <PadDesenho key="inst" valor={r.midias.assInstalador} onChange={(v) => midia('assInstalador', v)} erro={err('assInstalador')} />
            </Pergunta>
            <Pergunta titulo="Problemas encontrados ou observações (se houver)">
              <Texto linhas={3} valor={r.d.problemas} onChange={(v) => d({ problemas: v })} />
            </Pergunta>
            <Pergunta titulo="O supervisor Unigás acompanhou?">
              <Opcoes valor={r.d.supUnigas === null ? '' : r.d.supUnigas ? 'SIM' : 'NAO'} opcoes={SIM_NAO} onChange={(v) => d({ supUnigas: v === 'SIM' })} colunas={2} />
            </Pergunta>
            {r.d.supUnigas && (
              <>
                <Pergunta titulo="Supervisor Unigás" erro={err('supUnigasNome')}>
                  <Opcoes valor={r.d.supUnigasNome} opcoes={(pacote?.supervisores ?? []).map((s) => ({ v: s, r: s }))} onChange={(v) => d({ supUnigasNome: v })} colunas={1} />
                </Pergunta>
                <Pergunta titulo="Assinatura do supervisor Unigás" erro={err('assSupUnigas')}>
                  <PadDesenho key="supu" valor={r.midias.assSupUnigas} onChange={(v) => midia('assSupUnigas', v)} erro={err('assSupUnigas')} />
                </Pergunta>
              </>
            )}
            <Pergunta titulo="O supervisor Comgás está no local?">
              <Opcoes valor={r.d.supComgas === null ? '' : r.d.supComgas ? 'SIM' : 'NAO'} opcoes={SIM_NAO} onChange={(v) => d({ supComgas: v === 'SIM' })} colunas={2} />
            </Pergunta>
            {r.d.supComgas && (
              <>
                <Pergunta titulo="Nome do supervisor Comgás" erro={err('supComgasNome')}>
                  <Texto valor={r.d.supComgasNome} onChange={(v) => d({ supComgasNome: v })} erro={err('supComgasNome')} />
                </Pergunta>
                <Pergunta titulo="Assinatura do supervisor Comgás" erro={err('assSupComgas')}>
                  <PadDesenho key="supc" valor={r.midias.assSupComgas} onChange={(v) => midia('assSupComgas', v)} erro={err('assSupComgas')} />
                </Pergunta>
              </>
            )}
          </>
        )}

        {passo === 'conferir' && (
          <Conferir r={r} passos={passos} irPara={irPara} un={un} obraNome={obra?.condominio || obra?.nome || ''} d={d} />
        )}
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 mt-8 border-t border-line bg-card/95 px-4 py-3 backdrop-blur">
        <div className="flex gap-3">
          <button type="button" disabled={r.passo === 0} onClick={() => irPara(r.passo - 1)} className="flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-card text-[19px] font-semibold disabled:opacity-40">
            <ArrowLeft className="h-5 w-5" /> Voltar
          </button>
          {passo === 'conferir' ? (
            <button type="button" onClick={enviar} disabled={passos.filter((p) => p !== 'conferir').some((p) => Object.keys(faltas(p, r)).length)} className="flex min-h-[60px] flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-brand text-[19px] font-bold text-white disabled:opacity-40">
              <Send className="h-5 w-5" /> {r.d.executada ? 'Enviar OS' : 'Registrar visita'}
            </button>
          ) : (
            <button type="button" onClick={avancar} className="flex min-h-[60px] flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-brand text-[19px] font-bold text-white">
              Avançar <ArrowRight className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- etapas maiores

function PassoMateriais({ r, d }: { r: Rascunho; d: (p: Partial<DadosOS>) => void }) {
  const [busca, setBusca] = useState('');
  const t = busca.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const lista = MATERIAIS.filter((m) => !t || `${m.nome} ${m.medida}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(t));
  const n = Object.values(r.d.materiais).filter((x) => x.q > 0).length;
  const muda = (k: string, q: number, medida?: string) => {
    const atual = r.d.materiais[k];
    const novo = { ...r.d.materiais };
    if (q <= 0) delete novo[k];
    else novo[k] = { q, medida: medida ?? atual?.medida };
    d({ materiais: novo });
  };
  return (
    <>
      <div className="flex items-center justify-between text-[16px]">
        <span className="font-semibold">{n} {n === 1 ? 'item lançado' : 'itens lançados'}</span>
        <span className="text-muted">Se não usou material, é só avançar</span>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar material" className="min-h-[60px] w-full rounded-2xl border-2 border-line bg-card pl-12 pr-4 text-[19px] outline-none focus:border-brand" />
      </div>
      {[...new Set(lista.map((m) => m.grupo))].map((g) => (
        <div key={g}>
          <p className="mb-2 text-[15px] font-semibold uppercase tracking-wide text-muted">{g}</p>
          <div className="space-y-2">
            {lista.filter((m) => m.grupo === g).map((m) => {
              const v = r.d.materiais[m.k];
              const q = v?.q ?? 0;
              const passo = m.metro ? 0.5 : 1;
              return (
                <div key={m.k} className={cn('rounded-2xl border-2 p-3', q > 0 ? 'border-brand/50 bg-brand/[0.05]' : 'border-line bg-card')}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[17px] font-semibold leading-snug">{m.nome}</p>
                      <p className="text-[14px] text-muted">{m.anotar ? 'Medida a anotar' : m.medida}{m.metro ? ' · em metros' : ' · peça'}</p>
                    </div>
                    <button type="button" aria-label="Menos" onClick={() => muda(m.k, Math.max(0, q - passo))} className="grid h-[52px] w-[52px] place-items-center rounded-xl border-2 border-line"><Minus className="h-6 w-6" /></button>
                    <span className="w-12 text-center text-[21px] font-bold tabular">{String(q).replace('.', ',')}</span>
                    <button type="button" aria-label="Mais" onClick={() => muda(m.k, q + passo)} className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand text-white"><Plus className="h-6 w-6" /></button>
                  </div>
                  {m.anotar && q > 0 && <input value={v?.medida ?? ''} onChange={(e) => muda(m.k, q, e.target.value)} placeholder="Qual medida? (ex.: DN 100)" className="mt-2 min-h-[52px] w-full rounded-xl border-2 border-line bg-card px-3 text-[18px]" />}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

function PassoAparelhos({ r, d }: { r: Rascunho; d: (p: Partial<DadosOS>) => void }) {
  const ap = r.d.aparelhos;
  const set = (k: string, campo: string, v: string) => d({ aparelhos: { ...ap, [k]: { ...ap[k], [campo]: v } } });
  return (
    <>
      <p className="text-[16px] text-muted">Toque nos aparelhos que existem no apartamento.</p>
      <div className="grid grid-cols-2 gap-2">
        {APARELHOS_OS.map((a) => {
          const on = !!ap[a.k];
          return (
            <button key={a.k} type="button" onClick={() => { const n = { ...ap }; if (on) delete n[a.k]; else n[a.k] = { marca: '', modelo: '', estado: '' }; d({ aparelhos: n }); }} className={cn('min-h-[64px] rounded-2xl border-2 text-[19px] font-semibold', on ? 'border-brand bg-brand text-white' : 'border-line bg-card')}>
              {a.r}
            </button>
          );
        })}
      </div>
      {APARELHOS_OS.filter((a) => ap[a.k]).map((a) => (
        <div key={a.k} className="space-y-3 rounded-2xl border-2 border-line p-4">
          <p className="text-[20px] font-bold">{a.r}</p>
          <Texto valor={ap[a.k].marca} onChange={(v) => set(a.k, 'marca', v)} placeholder="Marca" />
          <Texto valor={ap[a.k].modelo} onChange={(v) => set(a.k, 'modelo', v)} placeholder="Modelo" />
          {a.k === 'fogao' && (
            <Pergunta titulo="Número de bocas">
              <Opcoes valor={ap[a.k].bocas ?? ''} opcoes={BOCAS.map((b) => ({ v: b, r: b }))} onChange={(v) => set(a.k, 'bocas', v)} />
            </Pergunta>
          )}
          {a.k === 'aquecedor' && (
            <>
              <Texto tipo="number" valor={ap[a.k].vazao ?? ''} onChange={(v) => set(a.k, 'vazao', v)} placeholder="Vazão (L/min)" />
              <Texto tipo="number" valor={ap[a.k].diamBoca ?? ''} onChange={(v) => set(a.k, 'diamBoca', v)} placeholder="Diâmetro da boca do aquecedor (mm)" />
              <Texto tipo="number" valor={ap[a.k].diamDuto ?? ''} onChange={(v) => set(a.k, 'diamDuto', v)} placeholder="Diâmetro do duto e terminal (mm)" />
            </>
          )}
          <Pergunta titulo="Como encontrou o aparelho">
            <Texto linhas={2} valor={ap[a.k].estado} onChange={(v) => set(a.k, 'estado', v)} placeholder="Ex.: faltando manípulo, pé quebrado" />
          </Pergunta>
        </div>
      ))}
    </>
  );
}

function Conferir({ r, passos, irPara, un, obraNome, d }: { r: Rascunho; passos: Passo[]; irPara: (i: number) => void; un?: Unidade; obraNome: string; d: (p: Partial<DadosOS>) => void }) {
  const pend = passos.map((p, i) => ({ p, i, f: Object.values(faltas(p, r)) })).filter((x) => x.p !== 'conferir' && x.f.length);
  const mats = Object.entries(r.d.materiais).filter(([, v]) => v.q > 0);
  return (
    <>
      {pend.length ? (
        <div className="space-y-2 rounded-2xl border-2 border-danger bg-danger/[0.05] p-4" data-erro>
          <p className="text-[19px] font-bold text-danger">Ainda falta:</p>
          {pend.map((x) => (
            <button key={x.p} type="button" onClick={() => irPara(x.i)} className="flex min-h-[56px] w-full items-center justify-between gap-2 rounded-xl bg-card px-4 text-left text-[17px]">
              <span><b>{TITULO[x.p]}</b>: {x.f.join(', ')}</span>
              <ArrowRight className="h-5 w-5 shrink-0" />
            </button>
          ))}
        </div>
      ) : (
        <p className="flex items-center gap-2 rounded-2xl bg-success/10 p-4 text-[18px] font-semibold text-success"><CheckCircle2 className="h-6 w-6" /> Tudo preenchido.</p>
      )}
      <div className="space-y-1.5 rounded-2xl border border-line p-4 text-[17px]">
        <p><b>Local:</b> {obraNome} · Bloco {un?.bloco} · Apto {un?.unidade}</p>
        <p><b>Tipo de gás:</b> {r.d.tipoGas || '—'}</p>
        {r.d.executada ? (
          <>
            <p><b>Atividades:</b> {r.d.atividades.length ? r.d.atividades.join('; ') : '—'}</p>
            <p><b>Materiais:</b> {mats.length ? mats.map(([k, v]) => { const m = MATERIAIS.find((x) => x.k === k); return `${m?.nome} ${v.medida || m?.medida || ''} × ${String(v.q).replace('.', ',')}`; }).join('; ') : 'nenhum'}</p>
            <p><b>Aparelhos:</b> {Object.keys(r.d.aparelhos).map((k) => APARELHOS_OS.find((a) => a.k === k)?.r).join(', ') || 'nenhum'}</p>
            {r.d.tipoGas === 'Central' && <p><b>Estanqueidade:</b> {r.d.estanq.resultado || '—'}</p>}
            <p><b>Cliente:</b> {r.d.clienteNome || '—'} {r.d.satisfacao && `(${r.d.satisfacao})`}</p>
          </>
        ) : (
          <p><b>Visita sem execução:</b> {r.d.motivo || '—'}{r.d.detalhes && ` — ${r.d.detalhes}`}</p>
        )}
      </div>
      <Pergunta titulo="Início e término">
        <div className="space-y-2">
          <Texto tipo="datetime-local" valor={r.d.inicio} onChange={(v) => d({ inicio: v })} />
          <Texto tipo="datetime-local" valor={r.d.fim} onChange={(v) => d({ fim: v })} />
        </div>
      </Pergunta>
    </>
  );
}
