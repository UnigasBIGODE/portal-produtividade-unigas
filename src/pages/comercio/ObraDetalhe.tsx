import { useState, type ReactNode } from 'react';
import { Check, CircleHelp, Save } from 'lucide-react';
import { useCom } from '@/context/ComercioContext';
import { mensagemErro } from '@/lib/api';
import { fmtD } from '@/lib/datas';
import { fmtBRL, fmtDataHora } from '@/lib/utils';
import { ETAPAS_COM, ROTULO_ABA, ROTULO_MODALIDADE, ROTULO_ST_COM, ROTULO_TIPO_COM, type EtapaCom, type ModalidadeCom, type PortalCom, type StatusEtapaCom, type TipoCom } from '@/lib/comercio/tipos';
import { enderecoCom, type CelulaEtapa, type EstadoEtapa, type ObraCalc } from '@/lib/comercio/calculos';
import { Aviso, Badge, Button, Dialog, Field, Input, Pills, Select, Tabs, Textarea, type Tom } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { DiasCom } from './comum';

export const ROTULO_ESTADO: Record<EstadoEtapa, string> = { ...ROTULO_ST_COM, INFORMADA: 'Executada, segundo a Carteira', DESCONHECIDA: 'Sem informação na Carteira' };
const TOM_ESTADO: Record<EstadoEtapa, Tom> = { PENDENTE: 'neutral', ANDAMENTO: 'info', CONCLUIDO: 'success', NA: 'neutral', INFORMADA: 'info', DESCONHECIDA: 'neutral' };

/** Atualiza uma etapa da Unigás. Nas etapas da Comgás, explica de onde vem a informação. */
export function EtapaEditorCom({ x, e, onSalvo }: { x: ObraCalc; e: EtapaCom; onSalvo?: () => void }) {
  const { pode, salvarEtapa, hoje } = useCom();
  const toast = useToast();
  const def = ETAPAS_COM.find((y) => y.k === e)!;
  const cel: CelulaEtapa = x.etapas[e];
  const [s, setS] = useState<StatusEtapaCom>(cel.reg?.s ?? (cel.s === 'INFORMADA' ? 'CONCLUIDO' : 'PENDENTE'));
  const [data, setData] = useState(cel.data ?? '');
  const [resp, setResp] = useState(cel.reg?.resp ?? '');
  const [salvando, setSalvando] = useState(false);
  if (def.lado === 'COMGAS' || !pode('editar'))
    return (
      <div className="space-y-3 text-[15px]">
        <p><Badge tom={TOM_ESTADO[cel.s]}>{ROTULO_ESTADO[cel.s]}</Badge>{cel.data && <span className="ml-2">em {fmtD(cel.data)}</span>}</p>
        {def.lado === 'COMGAS' ? (
          <Aviso tom="info">Esta etapa é da Comgás. Ela muda sozinha quando a Carteira é importada.<br />Situação atual: <b>{x.o.sit || '—'}</b></Aviso>
        ) : cel.reg && <p className="text-[13px] text-muted">Atualizado por {cel.reg.por} em {fmtDataHora(cel.reg.em)}</p>}
      </div>
    );
  const salvar = async () => {
    setSalvando(true);
    try {
      await salvarEtapa({ o: x.o.id, e, s, data: s === 'CONCLUIDO' || s === 'ANDAMENTO' ? data || (s === 'CONCLUIDO' ? hoje : null) : null, resp });
      toast({ tipo: 'sucesso', titulo: `${def.r}: ${ROTULO_ST_COM[s]}` });
      onSalvo?.();
    } catch (err) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(err) });
    } finally {
      setSalvando(false);
    }
  };
  return (
    <div className="space-y-4">
      {cel.s === 'INFORMADA' && <Aviso tom="info">A Carteira informa que a infra interna foi executada{cel.data ? ` em ${fmtD(cel.data)}` : ''}. Confira e salve para confirmar.</Aviso>}
      <Field label="Como está?"><Pills value={s} onChange={setS} itens={(Object.keys(ROTULO_ST_COM) as StatusEtapaCom[]).map((k) => ({ value: k, label: ROTULO_ST_COM[k] }))} /></Field>
      {(s === 'CONCLUIDO' || s === 'ANDAMENTO') && <Field label="Data" hint={s === 'CONCLUIDO' ? 'Em branco, vale a data de hoje.' : undefined}><Input type="date" value={data} onChange={(ev) => setData(ev.target.value)} /></Field>}
      <Field label="Responsável"><Input value={resp} onChange={(ev) => setResp(ev.target.value)} placeholder="opcional" /></Field>
      {cel.reg?.por && <p className="text-[13px] text-muted">Última atualização: {cel.reg.por} em {fmtDataHora(cel.reg.em)}</p>}
      <Button variant="brand" className="w-full" loading={salvando} onClick={salvar}><Save className="h-4 w-4" /> Salvar</Button>
    </div>
  );
}

const Info = ({ r, children }: { r: string; children: ReactNode }) => (
  <div className="min-w-0">
    <p className="text-[12px] text-muted">{r}</p>
    <p className="break-words text-[14px] font-medium">{children || <span className="text-muted">—</span>}</p>
  </div>
);

export function ObraDetalheCom({ id, fechar }: { id: string | null; fechar: () => void }) {
  const { obras } = useCom();
  const x = id ? obras.find((y) => y.o.id === id) : undefined;
  return (
    <Dialog open={!!x} onClose={fechar} size="lg" title={x ? x.o.cliente || `Processo ${x.o.id}` : ''} description={x ? `Processo ${x.o.id} · ${enderecoCom(x.o)} · ${x.o.cidade}` : ''}>
      {x && <Conteudo key={x.o.id} x={x} />}
    </Dialog>
  );
}

function Conteudo({ x }: { x: ObraCalc }) {
  const { dados, pode } = useCom();
  const [aba, setAba] = useState<'dados' | 'etapas' | 'comgas' | 'historico'>('dados');
  const [etapa, setEtapa] = useState<EtapaCom | null>(null);
  const hist = (dados?.historico ?? []).filter((h) => h.o === x.o.id).sort((a, b) => b.em.localeCompare(a.em));
  const o = x.o;
  const rvp = /^https:\/\//.test(o.rvp) ? o.rvp : '';
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-[14px]">
        <b>{x.rotuloAtual}</b> <DiasCom x={x} />
        <span className="w-full text-[13px] text-muted">{o.sit}</span>
      </div>
      {o.sumiu && <Aviso tom="warning">Este processo deixou de aparecer na Carteira em {fmtD(o.sumiu)}. Nada foi apagado.</Aviso>}
      <Tabs value={aba} onChange={setAba} itens={[{ value: 'dados', label: 'Dados da obra' }, { value: 'etapas', label: 'Etapas' }, { value: 'comgas', label: 'Carteira Comgás' }, { value: 'historico', label: 'Histórico', count: hist.length }]} />
      {aba === 'dados' && <FormPortal x={x} />}
      {aba === 'etapas' && (
        <ul className="divide-y divide-line">
          {ETAPAS_COM.map((e, i) => {
            const c = x.etapas[e.k];
            return (
              <li key={e.k} className="py-2.5">
                <button className="flex w-full items-center gap-3 text-left" onClick={() => setEtapa(etapa === e.k ? null : e.k)} aria-expanded={etapa === e.k}>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-elevated text-[12px] font-semibold">{c.s === 'CONCLUIDO' ? <Check className="h-4 w-4 text-success" /> : i + 1}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{e.r}</span><span className="text-[12px] text-muted">{e.lado === 'COMGAS' ? 'Comgás' : 'Unigás'}{c.data ? ` · ${fmtD(c.data)}` : ''}</span></span>
                  <Badge tom={TOM_ESTADO[c.s]}>{ROTULO_ESTADO[c.s]}</Badge>
                </button>
                {etapa === e.k && <div className="mt-3 rounded-2xl border border-line p-4"><EtapaEditorCom key={e.k} x={x} e={e.k} onSalvo={() => setEtapa(null)} /></div>}
              </li>
            );
          })}
        </ul>
      )}
      {aba === 'comgas' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Info r="Nota de Controle">{o.notaControle}</Info>
          <Info r="Nota de Orçamento (OR)">{o.or}</Info>
          <Info r="Nota de Infra">{o.infra}</Info>
          {pode('documentos') && <Info r="CPF/CNPJ">{o.cnpj}</Info>}
          {pode('telefone') && <Info r="Telefones">{[o.celular, o.telefone].filter(Boolean).join(' · ')}</Info>}
          <Info r="CEP">{o.cep}</Info>
          <Info r="Consultor">{o.consultor}</Info>
          <Info r="Engenheiro">{o.engenheiro}</Info>
          <Info r="Técnico Comgás">{o.tecnico}</Info>
          <Info r="Assinatura do contrato">{o.assinatura && fmtD(o.assinatura)}</Info>
          <Info r="Previsão de ligação">{o.previsao && fmtD(o.previsao)}</Info>
          <Info r="Ramal agendado">{o.ramalAgendado && fmtD(o.ramalAgendado)}</Info>
          <Info r="Validade da autorização">{o.validade && fmtD(o.validade)}</Info>
          <Info r="Situação do ramal">{o.sitRamal}</Info>
          <Info r="Infra interna">{[o.sitInfra, o.execInfra && fmtD(o.execInfra), o.tecnicoInfra].filter(Boolean).join(' · ')}</Info>
          <Info r="Observação do agendamento">{o.obsAgenda}</Info>
          <Info r="Micro / Pacote">{[o.micro && `Micro: ${o.micro}`, o.pacote].filter(Boolean).join(' · ')}</Info>
          <Info r="Aba de origem">{ROTULO_ABA[o.aba]}</Info>
          {rvp && <Info r="RVP"><a href={rvp} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">Abrir na Comgás</a></Info>}
        </div>
      )}
      {aba === 'historico' && (
        <div className="text-[14px]">
          {!hist.length && <p className="text-muted">A situação não mudou desde a primeira importação ({fmtD(o.primeira)}).</p>}
          <ul className="divide-y divide-line">{hist.map((h, i) => <li key={i} className="py-2.5"><b>{fmtD(h.em)}</b><span className="block text-muted">{h.de}</span><span className="block">→ {h.para}</span></li>)}</ul>
          {!!hist.length && <p className="mt-2 text-[12.5px] text-muted">A data é a da importação em que a mudança apareceu.</p>}
        </div>
      )}
    </div>
  );
}

const paraTexto = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));
const paraNum = (s: string) => { const t = s.trim(); if (!t) return null; return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); };

function FormPortal({ x }: { x: ObraCalc }) {
  const { pode, salvarObra } = useCom();
  const toast = useToast();
  const p = x.p;
  const [f, setF] = useState({ tipo: x.tipo as string, modalidade: p.modalidade as string, equipe: p.equipe, metragem: paraTexto(p.metragem), embutido: paraTexto(p.embutido), valor: paraTexto(p.valor), fogao: p.fogao, localRamal: p.localRamal, obs: p.obs });
  const [salvando, setSalvando] = useState(false);
  const escola = f.tipo.startsWith('ESCOLA') || x.o.aba !== 'CARTEIRA';
  if (!pode('editar'))
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Info r="Tipo">{ROTULO_TIPO_COM[x.tipo]}</Info><Info r="Modalidade">{ROTULO_MODALIDADE[p.modalidade]}</Info><Info r="Equipe">{p.equipe}</Info>
        <Info r="Metragem">{p.metragem !== null && `${paraTexto(p.metragem)} m`}</Info><Info r="Metros embutidos">{p.embutido !== null && `${paraTexto(p.embutido)} m`}</Info>
        {pode('valores') && <Info r="Valor">{p.valor !== null && fmtBRL(p.valor)}</Info>}
        <Info r="Local do ramal">{p.localRamal}</Info>{escola && <Info r="Fogão">{p.fogao}</Info>}<Info r="Observação">{p.obs}</Info>
      </div>
    );
  const nums = { metragem: paraNum(f.metragem), embutido: paraNum(f.embutido), valor: paraNum(f.valor) };
  const invalido = Object.values(nums).some((n) => n !== null && !(n >= 0));
  const salvar = async () => {
    setSalvando(true);
    try {
      const { valor, ...resto } = nums;
      // o tipo só vira ajuste manual se for diferente do que a Carteira indica
      await salvarObra(x.o.id, { tipo: (f.tipo === x.o.tipo ? '' : f.tipo) as TipoCom, modalidade: f.modalidade as ModalidadeCom, equipe: f.equipe, fogao: f.fogao, localRamal: f.localRamal, obs: f.obs, ...resto, ...(pode('valores') ? { valor } : {}) } as Partial<PortalCom>);
      toast({ tipo: 'sucesso', titulo: 'Dados da obra salvos' });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo"><Select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>{(Object.keys(ROTULO_TIPO_COM) as TipoCom[]).map((t) => <option key={t || '?'} value={t}>{ROTULO_TIPO_COM[t]}</option>)}</Select></Field>
        <Field label="Modalidade" hint={x.o.pacote ? `Na Carteira: pacote ${x.o.pacote}` : undefined}><Select value={f.modalidade} onChange={(e) => setF({ ...f, modalidade: e.target.value })}>{(Object.keys(ROTULO_MODALIDADE) as ModalidadeCom[]).map((t) => <option key={t || '?'} value={t}>{ROTULO_MODALIDADE[t]}</option>)}</Select></Field>
        <Field label="Equipe" hint="Use a sigla do encarregado para a obra aparecer para ele."><Input value={f.equipe} onChange={(e) => setF({ ...f, equipe: e.target.value.toUpperCase() })} /></Field>
        <Field label="Local do ramal"><Input value={f.localRamal} onChange={(e) => setF({ ...f, localRamal: e.target.value })} /></Field>
        <Field label="Metragem (m)"><Input inputMode="decimal" value={f.metragem} onChange={(e) => setF({ ...f, metragem: e.target.value })} /></Field>
        <Field label="Metros embutidos (m)"><Input inputMode="decimal" value={f.embutido} onChange={(e) => setF({ ...f, embutido: e.target.value })} /></Field>
        {pode('valores') && <Field label="Valor (R$)"><Input inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></Field>}
        {escola && <Field label="Fogão"><Input value={f.fogao} onChange={(e) => setF({ ...f, fogao: e.target.value })} placeholder="Ex.: 6 bocas Tramontina" /></Field>}
      </div>
      <Field label="Observação"><Textarea rows={3} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></Field>
      {invalido && <Aviso>Metragem, embutido e valor aceitam só números.</Aviso>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-[12.5px] text-muted"><CircleHelp className="h-3.5 w-3.5" /> {p.por ? `Salvo por ${p.por} em ${fmtDataHora(p.em)}` : 'Estes dados são do portal: a importação não altera.'}</span>
        <Button variant="brand" disabled={invalido} loading={salvando} onClick={salvar}><Save className="h-4 w-4" /> Salvar</Button>
      </div>
    </div>
  );
}
