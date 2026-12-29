import { useMemo, useState } from 'react';
import { Check, CircleDot, Minus } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useCom } from '@/context/ComercioContext';
import { cn, fmtInt } from '@/lib/utils';
import { fmtD } from '@/lib/datas';
import { ETAPAS_COM, type EtapaCom } from '@/lib/comercio/tipos';
import { enderecoCom } from '@/lib/comercio/calculos';
import { ChartCard } from '@/components/ChartCard';
import { Button, Dialog, PageHeader } from '@/components/ui';
import { BotoesExportar } from '@/pages/habitado/comum';
import { AvisoSimulacaoCom, EstadoCom, SeloSumiu, useFiltrosCom, VerComoCom } from './comum';
import { EtapaEditorCom, ObraDetalheCom, ROTULO_ESTADO } from './ObraDetalhe';

const PASSO = 100;
export default function EtapasCom() {
  useTitulo('Etapas · Comércio');
  const { obras, dados, pode } = useCom();
  const { linhas: filtradas, barra } = useFiltrosCom();
  const [cel, setCel] = useState<{ id: string; e: EtapaCom } | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [limite, setLimite] = useState(PASSO);
  const linhas = useMemo(() => [...filtradas].sort((a, b) => b.dias - a.dias || a.o.cliente.localeCompare(b.o.cliente)), [filtradas]);
  const x = cel ? obras.find((y) => y.o.id === cel.id) : undefined;
  return (
    <>
      <AvisoSimulacaoCom />
      <PageHeader
        eyebrow="Comércio"
        title="Etapas"
        subtitle="Do contrato à medição paga, uma obra por linha. O número é há quantos dias a obra está parada naquela etapa."
        actions={
          <>
            <VerComoCom />
            <BotoesExportar nome="comercio-etapas" abas={() => [{ nome: 'Etapas', linhas: linhas.map((l) => ({ 'Processo ID': l.o.id, Cliente: l.o.cliente, Endereço: enderecoCom(l.o), Cidade: l.o.cidade, Região: l.o.regiao, 'Situação Comgás': l.o.sit, 'Etapa atual': l.rotuloAtual, 'Dias parada': l.dias, ...Object.fromEntries(ETAPAS_COM.map((e) => [e.r, `${ROTULO_ESTADO[l.etapas[e.k].s]}${l.etapas[e.k].data ? ' ' + fmtD(l.etapas[e.k].data) : ''}`])) })) }]} />
          </>
        }
      />
      <EstadoCom>
        {barra}
        {dados && (
          <ChartCard
            title={`${fmtInt(linhas.length)} ${linhas.length === 1 ? 'obra' : 'obras'}`}
            description={
              <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
                <Leg cor="bg-success" t={`até ${dados.config.amarelo - 1} dias`} /><Leg cor="bg-warning" t={`${dados.config.amarelo} a ${dados.config.vermelho - 1}`} /><Leg cor="bg-danger" t={`${dados.config.vermelho} ou mais`} />
                <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5 text-success" /> concluída</span>
                <span className="inline-flex items-center gap-1"><CircleDot className="h-3.5 w-3.5 text-info" /> executada segundo a Carteira, falta confirmar</span>
                <span>? sem informação</span>
                {pode('editar') && <span>Clique numa etapa da Unigás para atualizar.</span>}
              </span>
            }
          >
            <div className="overflow-auto" style={{ maxHeight: 720 }}>
              <table className="w-full border-separate border-spacing-0 text-[13px]">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr>
                    <th className="sticky left-0 z-20 min-w-[240px] bg-card px-2 py-2 text-left font-semibold text-muted">Obra</th>
                    {ETAPAS_COM.map((e, i) => (
                      <th key={e.k} className="px-1 py-2 text-center font-semibold text-muted" title={e.r}>
                        <span className={cn('block text-[10.5px]', e.lado === 'UNIGAS' ? 'text-brand' : 'text-muted')}>{i + 1} · {e.lado === 'UNIGAS' ? 'Unigás' : 'Comgás'}</span>
                        <span className="block whitespace-nowrap text-[12px]">{e.curto}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhas.slice(0, limite).map((l) => (
                    <tr key={l.o.id} className="group">
                      <td className="sticky left-0 z-[1] border-t border-line bg-card px-2 py-1.5 group-hover:bg-elevated">
                        <button onClick={() => setAberta(l.o.id)} className="block max-w-[260px] text-left hover:text-brand">
                          <span className="block truncate font-semibold">{l.o.cliente || '(sem nome)'}</span>
                          <span className="block truncate text-[12px] text-muted">{l.o.id} · {enderecoCom(l.o)}</span>
                          {l.fora && <span className="block truncate text-[12px] font-semibold text-warning">{l.rotuloAtual} · {l.dias} d</span>}
                          <SeloSumiu x={l} />
                        </button>
                      </td>
                      {ETAPAS_COM.map((e) => {
                        const c = l.etapas[e.k];
                        const atual = l.atual === e.k;
                        return (
                          <td key={e.k} className="border-t border-line px-1 py-1.5 text-center group-hover:bg-elevated/60">
                            <button
                              onClick={() => setCel({ id: l.o.id, e: e.k })}
                              aria-label={`${e.r}, processo ${l.o.id}: ${ROTULO_ESTADO[c.s]}`}
                              title={`${e.r}: ${ROTULO_ESTADO[c.s]}${c.data ? ' em ' + fmtD(c.data) : ''}`}
                              className={cn(
                                'mx-auto grid h-8 w-11 place-items-center rounded-lg text-[12px] font-semibold tabular',
                                atual ? (l.cor === 'verde' ? 'bg-success text-white' : l.cor === 'amarelo' ? 'bg-warning text-white' : 'bg-danger text-white')
                                  : c.s === 'CONCLUIDO' ? 'bg-success/15 text-success'
                                  : c.s === 'INFORMADA' || c.s === 'ANDAMENTO' ? 'bg-info/15 text-info'
                                  : 'bg-[var(--vg-track)] text-muted',
                              )}
                            >
                              {atual ? l.dias : c.s === 'CONCLUIDO' ? <Check className="h-4 w-4" /> : c.s === 'INFORMADA' ? <CircleDot className="h-4 w-4" /> : c.s === 'NA' ? <Minus className="h-4 w-4" /> : c.s === 'DESCONHECIDA' ? '?' : '·'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {linhas.length > limite && <Button variant="secondary" className="mt-4 self-center" onClick={() => setLimite(limite + PASSO)}>Mostrar mais ({fmtInt(linhas.length - limite)} restantes)</Button>}
          </ChartCard>
        )}
      </EstadoCom>
      <Dialog open={!!x} onClose={() => setCel(null)} title={cel ? ETAPAS_COM.find((e) => e.k === cel.e)!.r : ''} description={x ? `${x.o.cliente} · ${enderecoCom(x.o)}` : ''}>
        {x && cel && <EtapaEditorCom key={cel.id + cel.e} x={x} e={cel.e} onSalvo={() => setCel(null)} />}
      </Dialog>
      <ObraDetalheCom id={aberta} fechar={() => setAberta(null)} />
    </>
  );
}
const Leg = ({ cor, t }: { cor: string; t: string }) => <span className="inline-flex items-center gap-1"><span className={cn('h-2.5 w-2.5 rounded-sm', cor)} /> {t}</span>;
