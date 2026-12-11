import { useMemo, useState } from 'react';
import { Check, Pencil, Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHab } from '@/context/HabitadoContext';
import { mensagemErro } from '@/lib/api';
import { fmtD } from '@/lib/datas';
import { fmtBRL, fmtDataHora, fmtP, cn } from '@/lib/utils';
import { APARELHOS, ETAPAS, ETAPAS_BM, GRUPOS_AVANCO, STATUS_OBRA, TIPOLOGIAS, nomeEnc, type BM, type EtapaKey, type EtapaObra, type Obra, type StatusEtapa } from '@/lib/habitado/tipos';
import { avancoPorGrupo, avancoTotal, corDias, etapaAtual, nomeObra, situacaoBM } from '@/lib/habitado/calculos';
import { ehNumero } from '@/lib/habitado/importar';
import { Aviso, Badge, Button, Dialog, Field, Input, Select, Tabs, Textarea } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { ChipDias, StatusBadge, rotuloMes } from './comum';
import { useAcoesHab } from './acoes';

export const ROTULO_ST_ETAPA: Record<StatusEtapa, string> = { PENDENTE: 'Pendente', ANDAMENTO: 'Em andamento', CONCLUIDO: 'Concluído', NA: 'Não se aplica' };
export const TOM_ST_ETAPA: Record<StatusEtapa, 'neutral' | 'info' | 'success'> = { PENDENTE: 'neutral', ANDAMENTO: 'info', CONCLUIDO: 'success', NA: 'neutral' };
const ADM = new Set<string>(ETAPAS.filter((e) => 'adm' in e && e.adm).map((e) => e.k));

/** Linha editável de uma etapa (status, data, responsável). */
export function EtapaEditor({ o, e, onSalvo }: { o: Obra; e: EtapaKey; onSalvo?: () => void }) {
  const { ix, pode, perfil, dados, hoje } = useHab();
  const acoes = useAcoesHab();
  const toast = useToast();
  const def = ETAPAS.find((x) => x.k === e)!;
  const reg = ix?.etapas.get(o.id)?.get(e);
  const [form, setForm] = useState({ s: reg?.s ?? 'PENDENTE', data: reg?.data ?? '', resp: reg?.resp || def.resp });
  const [salvando, setSalvando] = useState(false);
  const podeEditar = pode('etapa') && (perfil !== 'ADMINISTRATIVO' || ADM.has(e));
  const mudou = form.s !== (reg?.s ?? 'PENDENTE') || form.data !== (reg?.data ?? '') || form.resp !== (reg?.resp || def.resp);
  const dias = reg && reg.s !== 'CONCLUIDO' && reg.s !== 'NA' ? Math.max(0, Math.round((+new Date(hoje) - +new Date(reg.desde)) / 864e5)) : null;
  const salvar = async () => {
    setSalvando(true);
    try {
      await acoes.salvarEtapa({ o: o.id, e, s: form.s as StatusEtapa, data: form.data || null, resp: form.resp });
      toast({ tipo: 'sucesso', titulo: 'Etapa atualizada', descricao: `${def.r} · ${ROTULO_ST_ETAPA[form.s as StatusEtapa]}` });
      onSalvo?.();
    } catch (err) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(err) });
    } finally {
      setSalvando(false);
    }
  };
  return (
    <div className="grid items-center gap-2 border-b border-line py-2.5 last:border-0 md:grid-cols-[minmax(0,1.4fr)_170px_150px_minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="text-[13.5px] font-semibold">
          {ETAPAS.findIndex((x) => x.k === e) + 1}. {def.r}
        </p>
        <p className="text-[12px] text-muted">
          {reg?.por ? `Atualizado por ${reg.por} em ${fmtDataHora(reg.em)}` : 'Da carga inicial'}
          {dias !== null && dados && <> · <ChipDias dias={dias} cor={corDias(dias, dados.config)} curto /></>}
        </p>
      </div>
      {podeEditar ? (
        <>
          <Select value={form.s} onChange={(x) => setForm({ ...form, s: x.target.value as StatusEtapa })}>
            {(Object.keys(ROTULO_ST_ETAPA) as StatusEtapa[]).map((s) => (
              <option key={s} value={s}>{ROTULO_ST_ETAPA[s]}</option>
            ))}
          </Select>
          <Input type="date" value={form.data} onChange={(x) => setForm({ ...form, data: x.target.value })} aria-label="Data" />
          <Input value={form.resp} onChange={(x) => setForm({ ...form, resp: x.target.value })} placeholder="Responsável" aria-label="Responsável" />
          <Button size="sm" variant={mudou ? 'brand' : 'ghost'} disabled={!mudou} loading={salvando} onClick={salvar} aria-label="Salvar etapa">
            <Save className="h-3.5 w-3.5" />
          </Button>
        </>
      ) : (
        <>
          <Badge tom={TOM_ST_ETAPA[reg?.s ?? 'PENDENTE']}>{ROTULO_ST_ETAPA[reg?.s ?? 'PENDENTE']}</Badge>
          <span className="text-[13px]">{fmtD(reg?.data)}</span>
          <span className="truncate text-[13px] text-muted">{reg?.resp || def.resp || '—'}</span>
          <span />
        </>
      )}
    </div>
  );
}

/** Formulário de um BM (etapa, competência, valores, compensação e observação). */
export function BMEditor({ bm, aberto, fechar }: { bm: Partial<BM> | null; aberto: boolean; fechar: () => void }) {
  const { dados, podeValores, pode } = useHab();
  const acoes = useAcoesHab();
  const toast = useToast();
  const [f, setF] = useState<Partial<BM>>(bm ?? {});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const chave = bm?.id ?? 'novo';
  const [ultimo, setUltimo] = useState(chave);
  if (ultimo !== chave) {
    setUltimo(chave);
    setF(bm ?? {});
    setErro(null);
  }
  const num = (k: keyof BM) => (
    <Field label={ROT_VALOR[k as string]}>
      <Input
        inputMode="decimal"
        value={f[k] === null || f[k] === undefined ? '' : String(f[k]).replace('.', ',')}
        onChange={(e) => setF({ ...f, [k]: e.target.value === '' ? null : Number(e.target.value.replace(/\./g, '').replace(',', '.')) })}
        disabled={!pode('bm')}
      />
    </Field>
  );
  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      await acoes.salvarBM({ ...f, etapa: f.etapa ?? 'INFRA_FIM' });
      toast({ tipo: 'sucesso', titulo: 'BM salvo' });
      fechar();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  };
  const obras = [...(dados?.obras ?? [])].sort((a, b) => nomeObra(a).localeCompare(nomeObra(b)));
  return (
    <Dialog
      open={aberto}
      onClose={fechar}
      size="lg"
      title={bm?.id ? 'Boletim de medição' : 'Novo BM'}
      description={bm?.enderecoOrigem ? `Na planilha de BMs: ${bm.enderecoOrigem}` : undefined}
      footer={
        pode('bm') ? (
          <>
            <Button variant="ghost" onClick={fechar}>Cancelar</Button>
            <Button variant="brand" loading={salvando} onClick={salvar}><Save className="h-4 w-4" /> Salvar</Button>
          </>
        ) : (
          <Button variant="ghost" onClick={fechar}>Fechar</Button>
        )
      }
    >
      <div className="space-y-4">
        <Field label="Obra">
          <Select value={f.o ?? ''} onChange={(e) => setF({ ...f, o: e.target.value })} disabled={!pode('bm')}>
            <option value="">— sem vínculo —</option>
            {obras.map((o) => (
              <option key={o.id} value={o.id}>{nomeObra(o)} · {o.municipio}</option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Etapa do BM">
            <Select value={f.etapa ?? 'INFRA_FIM'} onChange={(e) => setF({ ...f, etapa: e.target.value as BM['etapa'] })} disabled={!pode('bm')}>
              {ETAPAS_BM.map((e, i) => (
                <option key={e.k} value={e.k}>{i + 1}. {e.r}</option>
              ))}
            </Select>
          </Field>
          <Field label="Competência" hint="Mês da medição">
            <Input type="month" value={/^\d{4}-\d{2}$/.test(f.competencia ?? '') ? f.competencia : ''} onChange={(e) => setF({ ...f, competencia: e.target.value })} disabled={!pode('bm')} />
          </Field>
          <Field label="Responsável">
            <Input value={f.resp ?? ''} onChange={(e) => setF({ ...f, resp: e.target.value })} disabled={!pode('bm')} />
          </Field>
        </div>
        <Field label="Datas das etapas">
          <div className="grid gap-2 sm:grid-cols-4">
            {ETAPAS_BM.map((e) => (
              <label key={e.k} className="text-[11.5px] text-muted">
                {e.r}
                <Input type="date" value={f.datas?.[e.k] ?? ''} onChange={(x) => setF({ ...f, datas: { ...(f.datas ?? {}), [e.k]: x.target.value || undefined } })} disabled={!pode('bm')} />
              </label>
            ))}
          </div>
        </Field>
        {podeValores && (
          <>
            <div className="grid gap-4 sm:grid-cols-4">
              {num('orcado')}
              {num('realizado')}
              <Field label="Diferença">
                <Input value={f.orcado != null && f.realizado != null ? fmtBRL(f.realizado - f.orcado) : '—'} disabled />
              </Field>
              {num('aCobrar')}
              {num('pendente')}
              {num('saldo')}
              {num('valorAtualizado')}
              {num('valorPago')}
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
              <Field label="Compensação: valor lançado na medição de outra obra">
                <Select value={f.compensaObra ?? ''} onChange={(e) => setF({ ...f, compensaObra: e.target.value })} disabled={!pode('bm')}>
                  <option value="">— nenhuma —</option>
                  {obras.filter((o) => o.id !== f.o).map((o) => (
                    <option key={o.id} value={o.id}>{nomeObra(o)}</option>
                  ))}
                </Select>
              </Field>
              {num('compensaValor')}
            </div>
          </>
        )}
        <Field label="Observação">
          <Textarea rows={3} value={f.obs ?? ''} onChange={(e) => setF({ ...f, obs: e.target.value })} disabled={!pode('bm')} />
        </Field>
        {erro && <Aviso>{erro}</Aviso>}
      </div>
    </Dialog>
  );
}
const ROT_VALOR: Record<string, string> = { orcado: 'Orçado (R$)', realizado: 'Realizado (R$)', aCobrar: 'A cobrar depois (R$)', pendente: 'Pendente (R$)', saldo: 'Saldo (R$)', valorAtualizado: 'Valor atualizado (R$)', valorPago: 'Valor sendo pago (R$)', compensaValor: 'Valor (R$)' };

function Campo({ r, v }: { r: string; v: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11.5px] text-muted">{r}</p>
      <p className="truncate text-[13.5px] font-medium">{v === '' || v === null || v === undefined ? <span className="text-muted">—</span> : v}</p>
    </div>
  );
}

/** Ficha da obra: dados, etapas, BM, avanço e cronograma. */
export function ObraDetalhe({ id, fechar }: { id: string | null; fechar: () => void }) {
  const { dados, ix, hoje, pode, podeValores } = useHab();
  const acoes = useAcoesHab();
  const toast = useToast();
  const [aba, setAba] = useState<'dados' | 'etapas' | 'bm' | 'avanco' | 'crono' | 'aptos'>('etapas');
  const [edit, setEdit] = useState<Partial<Obra> | null>(null);
  const [bmAberto, setBmAberto] = useState<Partial<BM> | null>(null);
  const o = id ? ix?.obra.get(id) : undefined;
  const ea = o && ix && dados ? etapaAtual(o, ix, dados.config, hoje) : null;
  const dias = useMemo(() => (o && ix ? [...(ix.dias.get(o.id) ?? [])].sort((a, b) => a.d.localeCompare(b.d)) : []), [o, ix]);
  if (!o || !ix || !dados) return null;
  const bms = ix.bms.get(o.id) ?? [];
  const grupos = avancoPorGrupo(o, ix);
  const total = avancoTotal(o, ix);
  const meses = [...new Set(dias.map((d) => d.d.slice(0, 7)))];
  const salvarObra = async () => {
    if (!edit) return;
    try {
      await acoes.salvarObra(o.id, edit);
      toast({ tipo: 'sucesso', titulo: 'Obra atualizada' });
      setEdit(null);
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    }
  };
  const campoEd = (k: keyof Obra, r: string, tipo: 'text' | 'date' | 'number' = 'text') => (
    <Field label={r}>
      <Input type={tipo} value={String(edit?.[k] ?? '')} onChange={(e) => setEdit({ ...edit, [k]: tipo === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value || (tipo === 'date' ? null : '') })} />
    </Field>
  );

  return (
    <>
      <Dialog
        open={!!id}
        onClose={fechar}
        size="lg"
        title={
          <span className="flex flex-wrap items-center gap-2">
            {nomeObra(o)} <StatusBadge s={o.status} />
            {o.provisoria && <Badge tom="warning">Chave provisória</Badge>}
          </span>
        }
        description={`${o.municipio || '—'} · ${o.regiao === 'VALE' ? 'Vale' : 'Interior'} · NC ${o.nc || '—'} · ${nomeEnc(o.enc)}${o.enc ? ` (${o.enc})` : ''}`}
      >
        <Tabs
          value={aba}
          onChange={setAba}
          itens={[
            { value: 'etapas', label: 'Etapas', count: ea?.concluidas },
            { value: 'dados', label: 'Dados' },
            { value: 'bm', label: 'BM', count: bms.length },
            { value: 'avanco', label: 'Avanço' },
            { value: 'crono', label: 'Cronograma' },
            { value: 'aptos', label: 'Apartamentos' },
          ]}
          className="mb-4"
        />
        {aba === 'dados' &&
          (edit ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Status">
                  <Select value={edit.status ?? o.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as Obra['status'] })}>
                    {STATUS_OBRA.map((s) => <option key={s.v} value={s.v}>{s.r}</option>)}
                  </Select>
                </Field>
                <Field label="Tipologia">
                  <Select value={edit.tipologia ?? o.tipologia} onChange={(e) => setEdit({ ...edit, tipologia: e.target.value })}>
                    <option value="">—</option>
                    {TIPOLOGIAS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </Select>
                </Field>
                <Field label="Aparelhos">
                  <Select value={edit.aparelhos ?? o.aparelhos} onChange={(e) => setEdit({ ...edit, aparelhos: e.target.value })}>
                    <option value="">—</option>
                    {APARELHOS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </Select>
                </Field>
                <Field label="Região">
                  <Select value={edit.regiao ?? o.regiao} onChange={(e) => setEdit({ ...edit, regiao: e.target.value as Obra['regiao'] })}>
                    <option value="INTERIOR">Interior</option>
                    <option value="VALE">Vale</option>
                  </Select>
                </Field>
                {campoEd('enc', 'Encarregado (sigla)')}
                {campoEd('udas', 'UDAs', 'number')}
                {campoEd('nc', 'Nota de Controle')}
                {campoEd('notaInfra', 'Nota de Infra')}
                {campoEd('municipio', 'Município')}
                {campoEd('gasOn', 'GAS ON', 'date')}
                {campoEd('ligacao', 'Ligação', 'date')}
                {campoEd('ramal', 'Ramal')}
                {campoEd('condominio', 'Condomínio')}
                {campoEd('tecnico', 'Técnico Comgás')}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button>
                <Button variant="brand" onClick={salvarObra}><Save className="h-4 w-4" /> Salvar</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
                <Campo r="UDAs" v={o.udas} />
                <Campo r="Tipologia" v={o.tipologia} />
                <Campo r="Aparelhos (BL)" v={o.aparelhos} />
                <Campo r="GAS ON" v={o.gasOn ? fmtD(o.gasOn) : ''} />
                <Campo r="Ligação" v={o.ligacao ? fmtD(o.ligacao) : ''} />
                <Campo r="Ramal" v={/^\d{4}-/.test(o.ramal) ? fmtD(o.ramal) : o.ramal} />
                <Campo r="RP · MAT · PROJ" v={[o.rp, o.mat, o.proj].map((x) => x || '—').join(' · ')} />
                <Campo r="DOCU · ART FINAL" v={[o.docu, o.artFinal].map((x) => x || '—').join(' · ')} />
                <Campo r="Nota de Infra" v={o.notaInfra} />
                <Campo r="Condomínio" v={o.condominio} />
                <Campo r="Técnico Comgás" v={o.tecnico} />
                <Campo r="Abas do cronograma" v={o.abas.join(' e ')} />
              </div>
              <p className="text-[12px] text-muted">Status {o.statusOrigem === 'controle' ? 'do Controle de Obras' : o.statusOrigem === 'manual' ? 'definido no portal' : 'deduzido do cronograma'}. Campos vazios não vieram nos arquivos.</p>
              {pode('editarObra') && (
                <Button variant="secondary" onClick={() => setEdit({ ...o })}><Pencil className="h-4 w-4" /> Editar dados</Button>
              )}
            </div>
          ))}
        {aba === 'etapas' && (
          <div>
            {ea?.etapa && (
              <p className="mb-2 text-[13px] text-muted">
                Etapa atual: <b className="text-fg">{ea.etapa.r}</b> · <ChipDias dias={ea.dias} cor={ea.cor} />
              </p>
            )}
            {ETAPAS.map((e) => (
              <EtapaEditor key={o.id + e.k} o={o} e={e.k} />
            ))}
          </div>
        )}
        {aba === 'bm' && (
          <div className="space-y-2">
            {!bms.length && <p className="text-[13px] text-muted">Nenhum BM para esta obra.</p>}
            {bms.map((b) => {
              const s = situacaoBM(b, ix, hoje);
              return (
                <button key={b.id} onClick={() => setBmAberto(b)} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 text-left hover:bg-elevated">
                  <span>
                    <b className="text-[13.5px]">{ETAPAS_BM.find((x) => x.k === b.etapa)?.r}</b>
                    <span className="block text-[12px] text-muted">Competência {rotuloMes(s.competencia)} · {b.origem === 'controle' ? 'do Controle de Obras' : b.origem === 'planilha' ? 'da planilha de BMs' : 'lançado no portal'}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {s.foraPrazo && <Badge tom="danger">Fora do prazo</Badge>}
                    {s.cobrar && <Badge tom="danger">Cobrar</Badge>}
                    {podeValores && b.realizado != null && <b className="tabular">{fmtBRL(b.realizado)}</b>}
                  </span>
                </button>
              );
            })}
            {pode('bm') && <Button variant="secondary" onClick={() => setBmAberto({ o: o.id, etapa: 'INFRA_FIM', datas: {} })}>Novo BM</Button>}
          </div>
        )}
        {aba === 'avanco' && (
          <div className="space-y-3">
            <p className="text-[13px] text-muted">Avanço total (média dos grupos): <b className="text-fg">{total === null ? 'sem lançamento' : fmtP(total)}</b></p>
            {GRUPOS_AVANCO.map((g) => {
              const v = grupos[g.k];
              return (
                <div key={g.k}>
                  <div className="mb-1 flex justify-between text-[13px]">
                    <span className="font-semibold">{g.r}</span>
                    <span className="text-muted">{v ? `${v.pct}% · ${fmtDataHora(v.em)}${v.situacao === 'PENDENTE' ? ' · aguardando aprovação' : ''}` : 'sem lançamento'}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--vg-track)]">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${v?.pct ?? 0}%` }} />
                  </div>
                </div>
              );
            })}
            <HistoricoAvanco o={o} />
          </div>
        )}
        {aba === 'aptos' && (() => {
          const a = dados.aptos?.find((x) => x.o === o.id);
          return a ? (
            <div className="space-y-3 text-[13.5px]">
              <p><b className="text-success">{a.feitas} feitas</b> · <b className="text-warning">{a.ausencia} com ausência</b> · {a.pendentes} pendentes · {a.unidades} unidades</p>
              <p className="text-muted">Teste do ramal: {a.ramaisFeitos ? `${a.ramaisFeitos} de ${a.ramais} realizado` : 'pendente'}</p>
              <Link to={`/habitado/apartamentos?o=${encodeURIComponent(o.id)}`} onClick={fechar}><Button variant="secondary" size="sm">Abrir mapa do prédio</Button></Link>
            </div>
          ) : (
            <p className="text-[13.5px] text-muted">Nenhum apartamento cadastrado. O cadastro é feito em Administração › Cadastro de apartamentos.</p>
          );
        })()}
        {aba === 'crono' && (
          <div className="space-y-3">
            {!meses.length && <p className="text-[13px] text-muted">Sem códigos no cronograma.</p>}
            {meses.map((m) => (
              <div key={m}>
                <p className="mb-1 text-[12px] font-semibold capitalize text-muted">{rotuloMes(m)}</p>
                <div className="flex flex-wrap gap-1">
                  {dias.filter((d) => d.d.startsWith(m)).map((d) => (
                    <span key={d.d} title={fmtD(d.d)} className={cn('rounded-md border px-1.5 py-0.5 text-[11.5px] tabular', ehNumero(d.c) ? 'border-info/30 bg-info/10 text-info' : d.c === 'I' || d.c === 'IC' ? 'border-brand/25 bg-brand/[0.07] text-brand' : 'border-line text-muted')}>
                      {d.d.slice(8)} <b>{d.c}</b>
                    </span>
                  ))}
                </div>
              </div>
            ))}
            <p className="text-[11.5px] text-muted">Números = ligações programadas no dia · I/IC = infra · AI alinhamento · INV inventário · R rescaldo · PG parada de gás.</p>
          </div>
        )}
      </Dialog>
      <BMEditor bm={bmAberto} aberto={!!bmAberto} fechar={() => setBmAberto(null)} />
    </>
  );
}

export function HistoricoAvanco({ o }: { o: Obra }) {
  const { ix, pode } = useHab();
  const acoes = useAcoesHab();
  const toast = useToast();
  const lista = ix?.avancos.get(o.id) ?? [];
  if (!lista.length) return null;
  const revisar = async (id: string, s: 'APROVADO' | 'DEVOLVIDO') => {
    const motivo = s === 'DEVOLVIDO' ? window.prompt('Motivo da devolução:') ?? '' : '';
    if (s === 'DEVOLVIDO' && !motivo.trim()) return;
    try {
      await acoes.revisarAvanco(id, s, motivo);
      toast({ tipo: 'sucesso', titulo: s === 'APROVADO' ? 'Lançamento aprovado' : 'Lançamento devolvido' });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível revisar', descricao: mensagemErro(e) });
    }
  };
  return (
    <div className="mt-4">
      <p className="label-xs mb-2">Histórico de lançamentos</p>
      <div className="space-y-2">
        {lista.map((a) => (
          <div key={a.id} className="rounded-xl border border-line p-3 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <b>{a.por}</b> · {fmtDataHora(a.em)}
              </span>
              <Badge tom={a.situacao === 'APROVADO' ? 'success' : a.situacao === 'DEVOLVIDO' ? 'danger' : 'warning'}>{a.situacao === 'PENDENTE' ? 'Aguardando Wagner' : a.situacao === 'APROVADO' ? `Aprovado${a.revisadoPor ? ' por ' + a.revisadoPor : ''}` : 'Devolvido'}</Badge>
            </div>
            <p className="mt-1 text-muted">
              {Object.entries(a.grupos).map(([g, v]) => `${GRUPOS_AVANCO.find((x) => x.k === g)?.r}: ${v}%`).join(' · ')}
            </p>
            {a.extras.map((x, i) => (
              <p key={i} className="text-[12.5px]">+ <b>{x.item}</b> — {x.justificativa}</p>
            ))}
            {a.obs && <p className="text-[12.5px] italic text-muted">{a.obs}</p>}
            {a.revisao && <p className="text-[12.5px] text-danger">Devolução: {a.revisao}</p>}
            {a.situacao === 'PENDENTE' && pode('revisar') && (
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => revisar(a.id, 'APROVADO')}><Check className="h-3.5 w-3.5" /> Aprovar</Button>
                <Button size="sm" variant="ghost" onClick={() => revisar(a.id, 'DEVOLVIDO')}>Devolver</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export type { EtapaObra };
