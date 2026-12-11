import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FolderArchive, MessageSquarePlus, Printer, Save, Search, Send } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useAuth } from '@/context/AuthContext';
import { useHab } from '@/context/HabitadoContext';
import { api, mensagemErro } from '@/lib/api';
import { cn, fmtInt } from '@/lib/utils';
import { nomeObra } from '@/lib/habitado/calculos';
import {
  APARELHOS_OS, MATERIAIS, PERGUNTAS_RISCO, RAMAL_VAZIO, UNIDADES_PRESSAO, situacaoUnidade,
  type DadosApartamentos, type DadosRamal, type Ramal, type SituacaoUnidade, type Unidade, type Visita, uuid,
} from '@/lib/habitado/adequacao';
import { ChartCard } from '@/components/ChartCard';
import { TabelaDados } from '@/components/TabelaDados';
import { Aviso, Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Pills, Tabs, Textarea } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacao, BotoesExportar, EstadoHab } from './comum';
import { Midia, PadDesenho } from './componentesCampo';
import { useAcoesHab } from './acoes';

const COR: Record<SituacaoUnidade['s'], string> = { FEITA: 'border-success/40 bg-success/12 text-success', AUSENCIA: 'border-warning/50 bg-warning/15 text-[#9a5b00] dark:text-warning', PENDENTE: 'border-line bg-elevated text-muted' };
const fmtDH = (s: string) => (s ? s.slice(0, 16).replace('T', ' ').replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1') : '—');

function Barra({ f, a, p }: { f: number; a: number; p: number }) {
  const t = f + a + p || 1;
  return (
    <div className="flex h-2.5 overflow-hidden rounded-full bg-[var(--vg-track)]">
      <div className="bg-success" style={{ width: `${(f / t) * 100}%` }} />
      <div className="bg-warning" style={{ width: `${(a / t) * 100}%` }} />
    </div>
  );
}

export default function Apartamentos() {
  useTitulo('Apartamentos · Habitado');
  const [sp, setSp] = useSearchParams();
  const o = sp.get('o') ?? '';
  return (
    <>
      <AvisoSimulacao />
      <EstadoHab>{o ? <ObraApartamentos o={o} voltar={() => setSp({})} /> : <ListaObras abrir={(x) => setSp({ o: x })} />}</EstadoHab>
    </>
  );
}

function ListaObras({ abrir }: { abrir: (o: string) => void }) {
  const { dados, ix } = useHab();
  const [busca, setBusca] = useState('');
  const aptos = (dados?.aptos ?? []).filter((a) => {
    const ob = ix?.obra.get(a.o);
    return ob && (!busca || `${ob.endereco} ${ob.numero} ${ob.municipio} ${ob.condominio}`.toLowerCase().includes(busca.toLowerCase()));
  });
  return (
    <>
      <PageHeader eyebrow="Habitado · Adequações" title="Apartamentos" subtitle="Obras com apartamentos cadastrados: o que foi feito, o que falta e onde houve ausência." />
      <div className="relative mb-5 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar obra" className="h-9 rounded-full pl-9 text-[13px]" />
      </div>
      {!aptos.length ? (
        <Card><EmptyState title="Nenhuma obra com apartamentos" description="O cadastro é feito em Administração › Cadastro de apartamentos." /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {aptos.map((a) => {
            const ob = ix!.obra.get(a.o)!;
            return (
              <button key={a.o} onClick={() => abrir(a.o)} className="vg-painel p-5 text-left transition-transform hover:-translate-y-0.5">
                <p className="truncate text-[15px] font-semibold">{ob.condominio || nomeObra(ob)}</p>
                <p className="truncate text-[12.5px] text-muted">{nomeObra(ob)} · {ob.municipio}</p>
                <div className="my-3"><Barra f={a.feitas} a={a.ausencia} p={a.pendentes} /></div>
                <p className="text-[12.5px]"><b className="text-success">{a.feitas} feitas</b> · <b className="text-warning">{a.ausencia} com ausência</b> · {a.pendentes} pendentes · {a.unidades} unidades</p>
                <p className="mt-1 text-[12.5px] text-muted">Teste do ramal: {a.ramaisFeitos ? `${a.ramaisFeitos} de ${a.ramais} realizado${a.ramaisEnviados ? ` · ${a.ramaisEnviados} enviado para laudo` : ''}` : 'pendente'}</p>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function ObraApartamentos({ o, voltar }: { o: string; voltar: () => void }) {
  const { ix, perfil } = useHab();
  const toast = useToast();
  const q = useQuery({ queryKey: ['habApto', o], queryFn: () => api<DadosApartamentos>('habApartamentos', { o }), staleTime: 0, refetchOnMount: 'always' });
  const [aba, setAba] = useState<'mapa' | 'relatorio' | 'obs' | 'ramal'>('mapa');
  const [filtro, setFiltro] = useState<'todas' | SituacaoUnidade['s']>('todas');
  const [bloco, setBloco] = useState('');
  const [aberta, setAberta] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const ob = ix?.obra.get(o);
  const d = q.data;
  const porU = useMemo(() => {
    const m = new Map<string, Visita[]>();
    (d?.visitas ?? []).forEach((v) => m.set(v.u, [...(m.get(v.u) ?? []), v]));
    m.forEach((l) => l.sort((a, b) => a.inicio.localeCompare(b.inicio)));
    return m;
  }, [d]);
  const sit = useMemo(() => new Map((d?.unidades ?? []).map((u) => [u.id, situacaoUnidade(porU.get(u.id) ?? [])])), [d, porU]);
  const cont = { f: 0, a: 0, p: 0 };
  sit.forEach((s) => (s.s === 'FEITA' ? cont.f++ : s.s === 'AUSENCIA' ? cont.a++ : cont.p++));
  const blocos = [...new Set((d?.unidades ?? []).map((u) => u.bloco))];
  const b = bloco || blocos[0] || '';
  const f = d?.ficha;
  const gestao = ['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'].includes(perfil ?? '');

  const dossie = async () => {
    setGerando(true);
    try {
      const r = await api<{ url: string; arquivos: number }>('habGerarDossie', { o });
      toast({ tipo: 'sucesso', titulo: 'Dossiê gerado no Drive', descricao: `${r.arquivos} arquivos na pasta restrita da obra.` });
      if (r.url && r.url !== '#pasta-demo') window.open(r.url, '_blank', 'noopener');
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível gerar', descricao: mensagemErro(e) });
    } finally {
      setGerando(false);
    }
  };

  const linhasRel = (d?.unidades ?? []).map((u) => {
    const vs = porU.get(u.id) ?? [];
    const s = sit.get(u.id)!;
    const ult = vs[vs.length - 1];
    return { u, s, vs, ult, obs: vs.flatMap((v) => [v.motivo && `${v.motivo}${v.dados?.detalhes ? ': ' + v.dados.detalhes : ''}`, v.dados?.problemas, ...Object.entries(v.dados?.aparelhos ?? {}).map(([k, a]) => a.estado && `${APARELHOS_OS.find((x) => x.k === k)?.r}: ${a.estado}`)]).filter(Boolean).join(' · ') };
  });
  type LR = (typeof linhasRel)[number];

  return (
    <>
      <Button variant="ghost" size="sm" onClick={voltar} className="mb-2"><ArrowLeft className="h-4 w-4" /> Todas as obras</Button>
      <PageHeader
        eyebrow="Habitado · Apartamentos"
        title={f?.condominio || (ob ? nomeObra(ob) : 'Obra')}
        subtitle={[f?.endInstalacao || (ob && nomeObra(ob)), f?.bairro, f?.cidade || ob?.municipio, ob?.nc && `NC ${ob.nc}`].filter(Boolean).join(' · ')}
        actions={
          <>
            {gestao && <Button variant="secondary" size="sm" loading={gerando} onClick={dossie}><FolderArchive className="h-4 w-4" /> Gerar dossiê final</Button>}
            <BotoesExportar nome={`apartamentos-${ob?.nc || o}`} abas={() => [{ nome: 'Apartamentos', linhas: linhasRel.map((l) => ({ Bloco: l.u.bloco, Andar: l.u.andar, Unidade: l.u.unidade, Situação: l.s.texto, Visitas: l.vs.length, 'Última visita': l.ult ? fmtDH(l.ult.inicio) : '', Instalador: l.ult?.instalador ?? '', Observações: l.obs })) }]} />
          </>
        }
      />
      {q.isLoading && <p className="text-muted">Carregando…</p>}
      {q.error && <Aviso>{mensagemErro(q.error)}</Aviso>}
      {d && (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-4">
            {[['Unidades', cont.f + cont.a + cont.p, ''], ['Feitas', cont.f, 'text-success'], ['Com ausência', cont.a, 'text-warning'], ['Pendentes', cont.p, 'text-muted']].map(([r, n, c]) => (
              <Card key={r as string} className="p-4"><p className="text-[12.5px] text-muted">{r}</p><p className={cn('text-[28px] font-bold tabular', c as string)}>{fmtInt(n as number)}</p></Card>
            ))}
          </div>
          <div className="mb-5"><Barra f={cont.f} a={cont.a} p={cont.p} /></div>
          <Tabs value={aba} onChange={setAba} itens={[{ value: 'mapa', label: 'Mapa' }, { value: 'relatorio', label: 'Relatório' }, { value: 'obs', label: 'Observações' }, { value: 'ramal', label: 'Teste do ramal', count: d.ramais.length }]} className="mb-5" />
          {aba === 'mapa' && (
            <ChartCard
              title={blocos.length > 1 ? `Bloco ${b}` : 'Mapa do prédio'}
              description="Do último andar para o térreo. Toque numa unidade para ver o histórico."
              acao={
                <div className="flex flex-wrap gap-2">
                  {blocos.length > 1 && <Pills value={b} onChange={setBloco} itens={blocos.map((x) => ({ value: x, label: x }))} />}
                  <Pills value={filtro} onChange={setFiltro} itens={[{ value: 'todas', label: 'Todas' }, { value: 'PENDENTE', label: 'Pendentes', count: cont.p }, { value: 'AUSENCIA', label: 'Com ausência', count: cont.a }, { value: 'FEITA', label: 'Feitas', count: cont.f }]} />
                </div>
              }
            >
              {!d.unidades.length ? (
                <p className="py-8 text-center text-muted">Nenhum apartamento cadastrado para esta obra.</p>
              ) : (
                <div className="space-y-2 overflow-x-auto">
                  {[...new Set(d.unidades.filter((u) => u.bloco === b).sort((x, y) => y.ordemAndar - x.ordemAndar).map((u) => u.andar))].map((andar) => (
                    <div key={andar} className="flex items-stretch gap-2">
                      <span className="flex w-32 shrink-0 items-center text-[12.5px] font-semibold text-muted">{andar}</span>
                      <div className="flex flex-wrap gap-2">
                        {d.unidades.filter((u) => u.bloco === b && u.andar === andar).sort((x, y) => x.ordem - y.ordem).map((u) => {
                          const s = sit.get(u.id)!;
                          return (
                            <button key={u.id} onClick={() => setAberta(u.id)} className={cn('min-w-[96px] rounded-xl border px-3 py-2 text-left transition-opacity', COR[s.s], filtro !== 'todas' && filtro !== s.s && 'opacity-25')}>
                              <span className="block text-[15px] font-bold text-fg">{u.unidade}</span>
                              <span className="block text-[11.5px] font-semibold">{s.texto}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ChartCard>
          )}
          {aba === 'relatorio' && (
            <ChartCard title="Relatório por unidade" description="Uma linha por unidade · exporte em Excel ou PDF no topo">
              <TabelaDados<LR>
                linhas={linhasRel.filter((l) => filtro === 'todas' || l.s.s === filtro)}
                chave={(l) => l.u.id}
                ordemInicial={{ k: 'bloco', d: 1 }}
                alturaMax={640}
                colunas={[
                  { k: 'bloco', rotulo: 'Bloco', valor: (l) => `${l.u.bloco}|${String(10000 - l.u.ordemAndar).padStart(6, '0')}|${l.u.ordem}`, celula: (l) => l.u.bloco },
                  { k: 'un', rotulo: 'Unidade', valor: (l) => l.u.unidade, celula: (l) => <button className="font-semibold hover:text-brand" onClick={() => setAberta(l.u.id)}>{l.u.unidade}</button> },
                  { k: 's', rotulo: 'Situação', valor: (l) => l.s.texto, celula: (l) => <Badge tom={l.s.s === 'FEITA' ? 'success' : l.s.s === 'AUSENCIA' ? 'warning' : 'neutral'}>{l.s.texto}</Badge> },
                  { k: 'n', rotulo: 'Visitas', tipo: 'int', valor: (l) => l.vs.length },
                  { k: 'ult', rotulo: 'Última visita', valor: (l) => l.ult?.inicio ?? '', celula: (l) => fmtDH(l.ult?.inicio ?? '') },
                  { k: 'inst', rotulo: 'Instalador', valor: (l) => l.ult?.instalador ?? '', esconder: 'lg' },
                  { k: 'obs', rotulo: 'Observações', semOrdem: true, celula: (l) => <span className="block max-w-[320px] truncate text-[12.5px] text-muted" title={l.obs}>{l.obs || '—'}</span>, esconder: 'md' },
                ]}
              />
            </ChartCard>
          )}
          {aba === 'obs' && <Observacoes d={d} abrir={setAberta} />}
          {aba === 'ramal' && <Ramais o={o} d={d} />}
        </>
      )}
      {d && aberta && <Historico u={d.unidades.find((x) => x.id === aberta)!} visitas={porU.get(aberta) ?? []} fechar={() => setAberta(null)} o={o} />}
    </>
  );
}

function Observacoes({ d, abrir }: { d: DadosApartamentos; abrir: (u: string) => void }) {
  const [busca, setBusca] = useState('');
  const un = new Map(d.unidades.map((u) => [u.id, u]));
  const itens = d.visitas.flatMap((v) => {
    const base = { u: v.u, em: v.inicio, por: v.instalador };
    return [
      ...(v.executada ? [] : [{ ...base, tipo: 'Ausência', texto: `${v.motivo}${v.dados?.detalhes ? ' — ' + v.dados.detalhes : ''}` }]),
      ...Object.entries(v.dados?.aparelhos ?? {}).filter(([, a]) => a.estado).map(([k, a]) => ({ ...base, tipo: `Aparelho (${APARELHOS_OS.find((x) => x.k === k)?.r})`, texto: a.estado })),
      ...(v.dados?.problemas ? [{ ...base, tipo: 'Problema', texto: v.dados.problemas }] : []),
      ...(v.dados?.clienteComentario ? [{ ...base, tipo: 'Cliente', texto: v.dados.clienteComentario }] : []),
      ...(v.complementos ?? []).map((c) => ({ u: v.u, em: c.em, por: c.por, tipo: 'Complemento', texto: c.texto })),
    ];
  });
  const t = busca.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const vis = itens.filter((x) => !t || `${x.tipo} ${x.texto}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(t)).sort((a, b) => b.em.localeCompare(a.em));
  return (
    <ChartCard title={`${vis.length} observações`} description="Aparelhos, ausências, problemas, comentários e complementos" acao={<div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: fogão, ausente, terminal" className="h-9 w-[260px] rounded-full pl-9 text-[13px]" /></div>}>
      <div className="divide-y divide-line">
        {vis.map((x, i) => {
          const u = un.get(x.u);
          return (
            <button key={i} onClick={() => abrir(x.u)} className="flex w-full gap-3 py-2.5 text-left hover:bg-elevated/60">
              <span className="w-28 shrink-0 text-[13px] font-semibold">Bl. {u?.bloco} · {u?.unidade}</span>
              <span className="min-w-0 flex-1 text-[13.5px]"><Badge className="mr-2">{x.tipo}</Badge>{x.texto}</span>
              <span className="shrink-0 text-right text-[12px] text-muted">{fmtDH(x.em)}<br />{x.por}</span>
            </button>
          );
        })}
        {!vis.length && <p className="py-8 text-center text-muted">Nada encontrado.</p>}
      </div>
    </ChartCard>
  );
}

function Historico({ u, visitas, fechar, o }: { u: Unidade; visitas: Visita[]; fechar: () => void; o: string }) {
  const s = situacaoUnidade(visitas);
  const [os, setOs] = useState<Visita | null>(null);
  return (
    <>
      <Dialog open onClose={fechar} title={`Bloco ${u.bloco} · ${u.unidade}`} description={`${u.andar} · ${s.texto}`} size="lg">
        {!visitas.length && <p className="text-muted">Nenhuma visita registrada.</p>}
        <ol className="space-y-3">
          {visitas.map((v, i) => (
            <li key={v.id} className="rounded-2xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[14px] font-semibold">{i + 1}ª visita · {fmtDH(v.inicio)}</p>
                <Badge tom={v.executada ? 'success' : 'warning'}>{v.executada ? 'Adequação executada' : `Não executada: ${v.motivo}`}</Badge>
              </div>
              <p className="mt-1 text-[13px] text-muted">Instalador: {v.instalador} · enviado em {fmtDH(v.enviadoEm)}</p>
              {v.dados?.detalhes && <p className="mt-1 text-[13px]">{v.dados.detalhes}</p>}
              {Object.entries(v.dados?.aparelhos ?? {}).filter(([, a]) => a.estado).map(([k, a]) => <p key={k} className="text-[13px]"><b>{APARELHOS_OS.find((x) => x.k === k)?.r}:</b> {a.estado}</p>)}
              {v.dados?.problemas && <p className="text-[13px]"><b>Observações:</b> {v.dados.problemas}</p>}
              {(v.complementos ?? []).map((c, k) => <p key={k} className="mt-1 rounded-lg bg-elevated px-2 py-1 text-[12.5px]"><b>Complemento</b> · {fmtDH(c.em)} · {c.por}: {c.texto}</p>)}
              <div className="mt-2 flex flex-wrap gap-2">
                {!v.executada && <Midia id={v.midias?.porta} alt="Foto da porta" className="max-h-64" />}
                {v.executada && <Button size="sm" variant="secondary" onClick={() => setOs(v)}>Ver OS completa</Button>}
                <Complementar v={v} o={o} />
              </div>
            </li>
          ))}
        </ol>
      </Dialog>
      {os && <OSCompleta v={os} u={u} fechar={() => setOs(null)} />}
    </>
  );
}

function Complementar({ v, o }: { v: Visita; o: string }) {
  const { perfil } = useHab();
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  if (perfil === 'COORDENACAO' || perfil === 'LIGACAO' || (perfil === 'INSTALADOR' && v.instaladorId !== usuario?.id)) return null;
  return aberto ? (
    <div className="w-full space-y-2">
      <Textarea rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Correção ou informação nova (o registro original não muda)" />
      <div className="flex gap-2">
        <Button size="sm" variant="brand" onClick={async () => { try { await api('habComplementar', { id: v.id, texto }); await qc.invalidateQueries({ queryKey: ['habApto', o] }); setAberto(false); setTexto(''); toast({ tipo: 'sucesso', titulo: 'Complemento registrado' }); } catch (e) { toast({ tipo: 'erro', titulo: 'Não foi possível', descricao: mensagemErro(e) }); } }}>Salvar complemento</Button>
        <Button size="sm" variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button>
      </div>
    </div>
  ) : (
    <Button size="sm" variant="ghost" onClick={() => setAberto(true)}><MessageSquarePlus className="h-4 w-4" /> Complementar</Button>
  );
}

/** OS de adequação completa, só leitura (com impressão/PDF). */
function OSCompleta({ v, u, fechar }: { v: Visita; u: Unidade; fechar: () => void }) {
  const d = v.dados;
  const R = { SIM: 'Sim', NAO: 'Não', NA: 'Não se aplica' } as const;
  const mats = Object.entries(d.materiais ?? {}).filter(([, x]) => x.q > 0);
  const Sec = ({ t, children }: { t: string; children: React.ReactNode }) => (
    <div className="break-inside-avoid border-b border-line py-3"><p className="label-xs mb-1.5">{t}</p><div className="space-y-0.5 text-[13.5px]">{children}</div></div>
  );
  return (
    <Dialog open onClose={fechar} size="lg" title={`OS de adequação · Bloco ${u.bloco} · ${u.unidade}`} description={`${fmtDH(v.inicio)} a ${fmtDH(v.fim)} · ${v.instalador} · tipo ${d.tipoGas}`} footer={<Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimir / PDF</Button>}>
      <div className="os-impressao">
        <Sec t="Segurança antes de começar">{PERGUNTAS_RISCO.map((q) => <p key={q.k}>{q.r} <b>{R[d.risco?.[q.k] as keyof typeof R] ?? '—'}</b></p>)}</Sec>
        <Sec t="Atividades">{(d.atividades ?? []).map((a) => <p key={a}>• {a}</p>)}</Sec>
        <Sec t="Materiais">{mats.length ? mats.map(([k, x]) => { const m = MATERIAIS.find((y) => y.k === k); return <p key={k}>{m?.nome} {x.medida || m?.medida} — <b>{String(x.q).replace('.', ',')}</b> {m?.metro ? 'm' : 'pç'}</p>; }) : <p>Nenhum</p>}</Sec>
        <Sec t="Aparelhos">{Object.entries(d.aparelhos ?? {}).length ? Object.entries(d.aparelhos).map(([k, a]) => <p key={k}><b>{APARELHOS_OS.find((x) => x.k === k)?.r}</b>: {[a.marca, a.modelo, a.bocas && `${a.bocas} bocas`, a.vazao && `${a.vazao} L/min`, a.diamBoca && `boca ${a.diamBoca} mm`, a.diamDuto && `duto ${a.diamDuto} mm`].filter(Boolean).join(' · ')}{a.estado && ` — encontrado: ${a.estado}`}</p>) : <p>Nenhum</p>}</Sec>
        {d.tipoGas === 'Central' && <Sec t="Teste de estanqueidade (adequação)"><p>1ª medição: {d.estanq.p1} {d.estanq.unidade} ({d.estanq.i1}–{d.estanq.f1}) · 2ª: {d.estanq.p2 || '—'} {d.estanq.p2 && d.estanq.unidade} ({d.estanq.i2}–{d.estanq.f2})</p><p>Resultado: <b>{d.estanq.resultado}</b> · manômetro {d.estanq.manometro || '—'}</p></Sec>}
        <Sec t="Desenho da instalação"><Midia id={v.midias?.isometrico} alt="Isométrico" className="max-h-80" /></Sec>
        <Sec t="Cliente"><p>{d.clienteNome} · satisfação: {d.satisfacao || '—'}</p>{d.clienteComentario && <p>Comentário: {d.clienteComentario}</p>}<Midia id={v.midias?.assCliente} alt="Assinatura do cliente" className="max-h-28" /></Sec>
        <Sec t="Assinaturas">
          <p>Instalador: {v.instalador}</p><Midia id={v.midias?.assInstalador} alt="Assinatura do instalador" className="max-h-28" />
          {d.supUnigas && <><p>Supervisor Unigás: {d.supUnigasNome}</p><Midia id={v.midias?.assSupUnigas} alt="Assinatura do supervisor Unigás" className="max-h-28" /></>}
          {d.supComgas && <><p>Supervisor Comgás: {d.supComgasNome}</p><Midia id={v.midias?.assSupComgas} alt="Assinatura do supervisor Comgás" className="max-h-28" /></>}
          {d.problemas && <p>Problemas/observações: {d.problemas}</p>}
        </Sec>
      </div>
    </Dialog>
  );
}

function Ramais({ o, d }: { o: string; d: DadosApartamentos }) {
  const { perfil, ix, pode } = useHab();
  const qc = useQueryClient();
  const toast = useToast();
  const acoes = useAcoesHab();
  const [novo, setNovo] = useState<number | null>(null);
  const n = Math.max(d.ficha?.ramais || 1, ...d.ramais.map((r) => r.n));
  const podeEnviar = ['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'].includes(perfil ?? '');
  const todosEnviados = d.ramais.length >= n && d.ramais.every((r) => r.status === 'ENVIADO');
  const etapaCad = ix?.etapas.get(o)?.get('CAD');
  const marcar = async (r: Ramal) => {
    try {
      await api('habRamalEnviado', { id: r.id });
      await qc.invalidateQueries({ queryKey: ['habApto', o] });
      qc.invalidateQueries({ queryKey: ['hab'] });
      toast({ tipo: 'sucesso', titulo: `Ramal ${r.n}: enviado para laudo e ART` });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível', descricao: mensagemErro(e) });
    }
  };
  return (
    <div className="space-y-4">
      {todosEnviados && pode('etapa') && etapaCad?.s !== 'CONCLUIDO' && etapaCad?.s !== 'ANDAMENTO' && ix?.obra.get(o) && (
        <Aviso tom="info">
          Todos os ramais foram enviados para laudo e ART. Atualizar a etapa 12 (CAD + laudo + ART final) para <b>Em andamento</b>?{' '}
          <Button size="sm" variant="secondary" className="ml-2" onClick={async () => { try { await acoes.salvarEtapa({ o, e: 'CAD', s: 'ANDAMENTO', data: null, resp: etapaCad?.resp || 'Felipe Ventrilho' }); toast({ tipo: 'sucesso', titulo: 'Etapa 12 em andamento' }); } catch (e) { toast({ tipo: 'erro', titulo: 'Não foi possível', descricao: mensagemErro(e) }); } }}>Atualizar etapa 12</Button>
        </Aviso>
      )}
      {Array.from({ length: n }, (_, i) => i + 1).map((k) => {
        const r = d.ramais.find((x) => x.n === k);
        return (
          <Card key={k} className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[15px] font-semibold">Ramal {k}</p>
              {r ? <Badge tom={r.status === 'ENVIADO' ? 'success' : 'info'}>{r.status === 'ENVIADO' ? 'Enviado para laudo e ART' : 'Realizado'}</Badge> : <Badge>Pendente</Badge>}
            </div>
            {r ? (
              <div className="mt-3 grid gap-x-6 gap-y-1 text-[13.5px] sm:grid-cols-2">
                <p>Data: <b>{r.dados.data}</b> · OS {r.dados.os || '—'} · {r.dados.inicio}–{r.dados.termino}</p>
                <p>Técnico: <b>{r.dados.tecnico}</b> · manômetro {r.dados.manometro}</p>
                <p>Pressão de trabalho: <b>{r.dados.pressaoTrabalho} {r.dados.unTrabalho}</b></p>
                <p>Pressão do teste (leitura): <b>{r.dados.pressaoTeste} {r.dados.unTeste}</b></p>
                <p>Ocorrências de vazamento: <b>{r.dados.vazamento}</b></p>
                <p>Construtora: {r.dados.construtora || '—'} · CNPJ {r.dados.cnpj || '—'} · CEP {r.dados.cep || '—'}</p>
                <p>Acompanhou: <b>{r.dados.responsavelNome}</b>{r.dados.responsavelFuncao && ` (${r.dados.responsavelFuncao})`}</p>
                <p>Registrado por {r.por} em {fmtDH(r.em)}{r.enviadoEm && ` · enviado por ${r.enviadoPor} em ${fmtDH(r.enviadoEm)}`}</p>
                <div className="sm:col-span-2"><Midia id={r.midias?.assResponsavel} alt="Assinatura do responsável" className="max-h-28" /></div>
                {r.status !== 'ENVIADO' && podeEnviar && <div className="sm:col-span-2"><Button size="sm" variant="secondary" onClick={() => marcar(r)}><Send className="h-4 w-4" /> Marcar como enviado</Button></div>}
              </div>
            ) : (
              perfil !== 'COORDENACAO' && <Button className="mt-3" size="sm" variant="brand" onClick={() => setNovo(k)}>Registrar teste do ramal {k}</Button>
            )}
          </Card>
        );
      })}
      {novo !== null && <FormRamal o={o} n={novo} d={d} fechar={() => setNovo(null)} />}
    </div>
  );
}

const ROT_RAMAL: Partial<Record<keyof DadosRamal, string>> = { data: 'Data', inicio: 'Início', termino: 'Término', pressaoTrabalho: 'Pressão de trabalho', unTrabalho: 'Unidade da pressão de trabalho', pressaoTeste: 'Pressão do teste (leitura)', unTeste: 'Unidade da pressão do teste', vazamento: 'Ocorrências de vazamento', manometro: 'Nº do manômetro', tecnico: 'Técnico que executou', responsavelNome: 'Nome do responsável' };

function FormRamal({ o, n, d, fechar }: { o: string; n: number; d: DadosApartamentos; fechar: () => void }) {
  const { ix } = useHab();
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<DadosRamal>({ ...RAMAL_VAZIO(), tecnico: usuario?.nome ?? '' });
  const [ass, setAss] = useState<string | undefined>();
  const [falta, setFalta] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const ob = ix?.obra.get(o);
  const set = (k: keyof DadosRamal) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const salvar = async () => {
    const fl = (Object.keys(ROT_RAMAL) as (keyof DadosRamal)[]).filter((k) => !String(f[k]).trim()).map((k) => ROT_RAMAL[k]!);
    if (!ass) fl.push('Assinatura do responsável');
    setFalta(fl);
    if (fl.length) return;
    setSalvando(true);
    try {
      await api('habSalvarRamal', { ramal: { id: uuid(), o, n, dados: f }, midias: { assResponsavel: ass } });
      await qc.invalidateQueries({ queryKey: ['habApto', o] });
      qc.invalidateQueries({ queryKey: ['hab'] });
      toast({ tipo: 'sucesso', titulo: `Teste do ramal ${n} registrado` });
      fechar();
    } catch (e) {
      setFalta([mensagemErro(e)]);
    } finally {
      setSalvando(false);
    }
  };
  const Un = ({ k }: { k: 'unTrabalho' | 'unTeste' }) => (
    <Input list="unidades-pressao" value={f[k]} onChange={set(k)} placeholder="Unidade" className="w-32" />
  );
  return (
    <Dialog open onClose={fechar} size="lg" title={`Teste de estanqueidade · Ramal ${n} (F-010)`} description={`${d.ficha?.condominio || (ob ? nomeObra(ob) : '')} · ${d.ficha?.endInstalacao || (ob ? nomeObra(ob) : '')} · ${d.ficha?.cidade || ob?.municipio || ''}`} footer={<><Button variant="ghost" onClick={fechar}>Cancelar</Button><Button variant="brand" loading={salvando} onClick={salvar}><Save className="h-4 w-4" /> Salvar teste</Button></>}>
      <datalist id="unidades-pressao">{UNIDADES_PRESSAO.map((u) => <option key={u} value={u} />)}</datalist>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={<span>Construtora <Badge tom="warning" className="ml-1 px-1.5 py-0 text-[10px]">a confirmar</Badge></span>}><Input value={f.construtora} onChange={set('construtora')} /></Field>
          <Field label="CNPJ"><Input value={f.cnpj} onChange={set('cnpj')} /></Field>
          <Field label="CEP"><Input value={f.cep} onChange={set('cep')} /></Field>
        </div>
        <p className="rounded-xl bg-elevated px-3 py-2 text-[12.5px] text-muted">Lembrete da folha: teste inicial com pressão de no mínimo 1,5 vez a pressão de trabalho máxima admitida, e não menor que 20 kPa. O portal não calcula nem valida a pressão e não converte unidades.</p>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Data *"><Input type="date" value={f.data} onChange={set('data')} /></Field>
          <Field label="Nº da OS"><Input value={f.os} onChange={set('os')} /></Field>
          <Field label="Início *"><Input type="time" value={f.inicio} onChange={set('inicio')} /></Field>
          <Field label="Término *"><Input type="time" value={f.termino} onChange={set('termino')} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pressão de trabalho *"><div className="flex gap-2"><Input value={f.pressaoTrabalho} onChange={set('pressaoTrabalho')} /><Un k="unTrabalho" /></div></Field>
          <Field label="Pressão do teste (leitura) *"><div className="flex gap-2"><Input value={f.pressaoTeste} onChange={set('pressaoTeste')} /><Un k="unTeste" /></div></Field>
        </div>
        <Field label="Ocorrências de vazamento *">
          <Pills value={f.vazamento || ('' as DadosRamal['vazamento'])} onChange={(v) => setF({ ...f, vazamento: v })} itens={[{ value: 'Não houve', label: 'Não houve ocorrências de vazamento' }, { value: 'Houve', label: 'Houve ocorrências de vazamento' }]} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nº do manômetro *"><Input value={f.manometro} onChange={set('manometro')} /></Field>
          <Field label="Teste executado pelo técnico *"><Input value={f.tecnico} onChange={set('tecnico')} /></Field>
        </div>
        <p className="label-xs pt-2">Responsável pelo acompanhamento do teste</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome *"><Input value={f.responsavelNome} onChange={set('responsavelNome')} /></Field>
          <Field label="Função"><Input value={f.responsavelFuncao} onChange={set('responsavelFuncao')} placeholder="Síndico, zelador…" /></Field>
        </div>
        <div><p className="mb-1.5 text-[13px] font-medium text-ink">Assinatura do responsável *</p><PadDesenho valor={ass} onChange={setAss} /></div>
        {falta.length > 0 && <Aviso>Falta: {falta.join(', ')}.</Aviso>}
      </div>
    </Dialog>
  );
}
