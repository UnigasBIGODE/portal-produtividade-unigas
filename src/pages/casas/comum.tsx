import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { House, Save, Upload } from 'lucide-react';
import { mensagemErro } from '@/lib/api';
import { fmtD } from '@/lib/datas';
import { cn, fmtBRL, fmtDataHora } from '@/lib/utils';
import { infoSit, ROTULO_REG, ROTULO_SERV, type Situacao } from '@/lib/casas/tipos';
import { liberado, type Unidade } from '@/lib/casas/calculos';
import { Aviso, Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, Input, Skeleton, Textarea } from '@/components/ui';
import { useToast } from '@/components/Toast';
import type { useCas } from './useCas';

type Cas = ReturnType<typeof useCas>;

export function EstadoCas({ cas, children }: { cas: Cas; children: ReactNode }) {
  if (cas.carregando) return <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-72" /></div>;
  if (cas.erro && !cas.dados) return <Card><ErrorState mensagem={mensagemErro(cas.erro)} onRetry={cas.recarregar} /></Card>;
  if (!cas.dados?.notas.length && !cas.dados?.lecoms.length)
    return <Card><EmptyState icon={<House className="h-6 w-6" />} title="Nenhuma nota carregada ainda" description="Suba a programação, as planilhas de medição, o SAP, o GESC e o controle de Lecom." action={<Link to="/casas/importar"><Button variant="brand"><Upload className="h-4 w-4" /> Importar planilhas</Button></Link>} /></Card>;
  return <>{children}</>;
}

export const SeloSit = ({ s }: { s: Situacao }) => { const i = infoSit(s); return <span title={i.dica}><Badge tom={i.tom}>{i.r}</Badge></span>; };

export function Cartao({ t, v, d, ativo, onClick }: { t: string; v: string; d?: string; ativo?: boolean; onClick?: () => void }) {
  const corpo = <><p className="text-[13.5px] font-semibold text-muted">{t}</p><p className="mt-1 text-[24px] font-bold tabular">{v}</p>{d && <p className="text-[12.5px] text-muted">{d}</p>}</>;
  return onClick ? <button onClick={onClick} aria-pressed={ativo} className="text-left"><Card className={cn('h-full p-5 transition-colors hover:border-brand/40', ativo && 'border-brand/50 bg-brand/[0.05]')}>{corpo}</Card></button> : <Card className="p-5">{corpo}</Card>;
}

const Info = ({ r, children }: { r: string; children: ReactNode }) => <div className="min-w-0"><p className="text-[12px] text-muted">{r}</p><p className="break-words text-[14px] font-medium">{children || <span className="text-muted">—</span>}</p></div>;

export function DetalheNota({ cas, k, fechar }: { cas: Cas; k: string | null; fechar: () => void }) {
  const u = k ? cas.calc?.unidades.find((x) => x.k === k) : undefined;
  return (
    <Dialog open={!!u} onClose={fechar} size="lg" title={u ? `Nota ${u.n.nota} · ${ROTULO_SERV[u.serv]}` : ''} description={u ? `${u.n.endereco || 'Sem endereço'} · ${u.n.cidade} · ${ROTULO_REG[u.n.reg]}` : ''}>
      {u && <Conteudo key={u.k} cas={cas} u={u} />}
    </Dialog>
  );
}

function Conteudo({ cas, u }: { cas: Cas; u: Unidade }) {
  const toast = useToast();
  const [lecom, setLecom] = useState(u.p?.lecom ?? '');
  const [obs, setObs] = useState(u.p?.obs ?? '');
  const [ocupado, setOcupado] = useState(false);
  const n = u.n;
  const salvar = async (campos: { lecom?: string; verificado?: boolean; obs?: string }, ok: string) => {
    setOcupado(true);
    try { await cas.salvar([`${n.nota}|${u.serv}`], campos); toast({ tipo: 'sucesso', titulo: ok }); } catch (e) { toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) }); } finally { setOcupado(false); }
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-[14px]"><SeloSit s={u.sit} /><span className="text-muted">{infoSit(u.sit).dica}.</span></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Info r="Ramal executado">{n.ramal && fmtD(n.ramal)}</Info>
        <Info r="Interna executada">{n.interna && fmtD(n.interna)}</Info>
        <Info r="Ligação executada">{n.ligacao && fmtD(n.ligacao)}</Info>
        <Info r="Status no SAP">{n.sap && <>{n.sap} <span className="text-[12.5px] text-muted">({liberado(n.sap) ? 'libera' : 'não libera'}, {n.sapRef.length === 7 ? n.sapRef.split('-').reverse().join('/') : fmtD(n.sapRef)})</span></>}</Info>
        {u.serv === 'RAMAL' && <Info r="ID do ramal">{u.id && <>{u.id} <span className="text-[12.5px] text-muted">({n.id ? 'SAP' : 'só no GESC'})</span></>}</Info>}
        <Info r="GESC">{n.gStatus}</Info>
        {u.serv === 'RAMAL' && <Info r="Tipo do ramal (GESC)">{[n.gTipo, n.gDiam, n.gPressao].filter(Boolean).join(' · ')}</Info>}
        <Info r="Segmento">{n.segmento}</Info>
        {u.serv === 'INTERNA' && <Info r="Pacote">{n.pacote}</Info>}
        <Info r="Lecom">{u.lecom && <>{u.lecom} {u.lec && <span className="text-[12.5px] text-muted">({u.lec.status}: {u.lec.etapa})</span>}</>}</Info>
      </div>
      {!!u.itens.filter((i) => i.cod).length && (
        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead><tr className="text-left text-[12px] text-muted"><th className="py-2 pr-3">Serviço medido</th><th className="pr-3">Mês</th><th className="pr-3 text-right">Qtd</th><th className="pr-3 text-right">Preço</th><th className="text-right">Total</th></tr></thead>
            <tbody className="divide-y divide-line">
              {u.itens.filter((i) => i.cod).map((i, j) => <tr key={j}><td className="py-2 pr-3">{i.descr}<span className="block text-[12px] text-muted">{i.cod}</span></td><td className="pr-3">{i.mes.split('-').reverse().join('/')}</td><td className="pr-3 text-right tabular">{i.qtd ?? '—'}</td><td className="pr-3 text-right tabular">{i.preco === null ? '—' : fmtBRL(i.preco)}</td><td className="text-right tabular">{i.total === null ? '—' : fmtBRL(i.total)}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
      {u.valor === null && u.serv === 'RAMAL' && <p className="text-[13.5px] text-muted">As planilhas de medição não trazem o valor do ramal. O cálculo pela tabela do contrato entra na próxima fase.</p>}
      {u.daPlanilha ? <Aviso tom="info">Este Lecom veio da planilha de medição. Para mudar, corrija lá e importe de novo.</Aviso> : (
        <div className="space-y-4 rounded-2xl border border-line p-4">
          {u.sit === 'CONFERIR' && <div className="flex flex-wrap items-center justify-between gap-3 text-[14px]"><span>Se já foi medido, informe o Lecom. Se não foi:</span><Button variant="secondary" loading={ocupado} onClick={() => salvar({ verificado: true }, 'Marcada como pronta para medir')}>Ainda não foi medido</Button></div>}
          {u.p?.verificado && !u.lecom && <div className="flex flex-wrap items-center justify-between gap-3 text-[14px]"><span>Conferido por {u.p.por}: ainda não foi medido.</span><Button variant="ghost" loading={ocupado} onClick={() => salvar({ verificado: false }, 'Voltou para conferência')}>Desfazer</Button></div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Lecom"><Input inputMode="numeric" value={lecom} onChange={(e) => setLecom(e.target.value.replace(/\D/g, ''))} placeholder="Número da medição" /></Field>
            <Field label="Observação"><Textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[12.5px] text-muted">{u.p?.por ? `Última alteração: ${u.p.por} em ${fmtDataHora(u.p.em)}` : 'A importação não altera o que for salvo aqui.'}</span>
            <Button variant="brand" loading={ocupado} onClick={() => salvar({ lecom, obs }, 'Nota salva')}><Save className="h-4 w-4" /> Salvar</Button>
          </div>
        </div>
      )}
    </div>
  );
}
