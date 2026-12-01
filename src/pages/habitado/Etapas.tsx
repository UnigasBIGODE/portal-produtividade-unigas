import { useMemo, useState } from 'react';
import { Check, Minus, Save, Settings2 } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { mensagemErro } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ETAPAS, ROTULO_STATUS, type EtapaKey, type Obra } from '@/lib/habitado/tipos';
import { corDias, etapaAtual, nomeObra } from '@/lib/habitado/calculos';
import { ChartCard } from '@/components/ChartCard';
import { Button, Dialog, Field, Input, PageHeader, Pills } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacao, BotoesExportar, EstadoHab, FiltrosHabitado, StatusBadge, VerComo } from './comum';
import { EtapaEditor, ObraDetalhe, ROTULO_ST_ETAPA } from './ObraDetalhe';
import { useAcoesHab } from './acoes';

const CURTO: Record<EtapaKey, string> = { NOTA_INFRA: 'Nota infra', ART_INICIO: 'ART início', CARTA: 'Carta', PASTA: 'Pasta', MATERIAIS: 'Materiais DHL', AVISOS: 'Avisos', ABRIGOS: 'Abrigos', INFRA_INI: 'Infra ini.', INFRA_FIM: 'Infra fim', PASTA_DEV: 'Pasta dev.', DOC_CONF: 'Doc. conf.', CAD: 'CAD/laudo/ART', ENVIO: 'Envio' };

export default function EtapasHab() {
  useTitulo('Etapas · Habitado');
  const { obras, ix, dados, hoje, perfil } = useHab();
  const acoes = useAcoesHab();
  const toast = useToast();
  const [ver, setVer] = useState<'ativas' | 'todas'>('ativas');
  const [cel, setCel] = useState<{ o: Obra; e: EtapaKey } | null>(null);
  const [obraAberta, setObraAberta] = useState<string | null>(null);
  const [cfg, setCfg] = useState<{ amarelo: number; vermelho: number } | null>(null);
  const linhas = useMemo(() => {
    if (!ix || !dados) return [];
    return obras
      .filter((o) => ver === 'todas' || o.status !== 'ENCERRADA')
      .map((o) => ({ o, ea: etapaAtual(o, ix, dados.config, hoje) }))
      .sort((a, b) => (b.ea.etapa ? b.ea.dias : -1) - (a.ea.etapa ? a.ea.dias : -1));
  }, [obras, ix, dados, hoje, ver]);

  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Prédios"
        title="Etapas da obra"
        subtitle="Da nota de infra ao envio ao cliente. A cor mostra há quantos dias a obra está parada na etapa atual."
        actions={
          <>
            <VerComo />
            {perfil === 'ADMIN' && dados && (
              <Button variant="secondary" size="sm" onClick={() => setCfg({ ...dados.config })}>
                <Settings2 className="h-4 w-4" /> Cores
              </Button>
            )}
            <BotoesExportar
              nome="habitado-etapas"
              abas={() => [
                {
                  nome: 'Etapas',
                  linhas: linhas.map(({ o, ea }) => ({
                    Obra: nomeObra(o),
                    Status: ROTULO_STATUS[o.status],
                    'Etapa atual': ea.etapa?.r ?? 'Concluída',
                    'Dias parada': ea.etapa ? ea.dias : '',
                    ...Object.fromEntries(ETAPAS.map((e) => {
                      const r = ix?.etapas.get(o.id)?.get(e.k);
                      return [e.r, `${ROTULO_ST_ETAPA[r?.s ?? 'PENDENTE']}${r?.data ? ' ' + r.data : ''}`];
                    })),
                  })),
                },
              ]}
            />
          </>
        }
      />
      <EstadoHab>
        <div className="no-print mb-6 flex flex-wrap items-center gap-3">
          <FiltrosHabitado semMes />
          <Pills value={ver} onChange={setVer} itens={[{ value: 'ativas', label: 'Sem as encerradas' }, { value: 'todas', label: 'Todas' }]} />
        </div>
        {dados && (
          <ChartCard
            title={`${linhas.length} obras`}
            description={
              <span className="inline-flex flex-wrap items-center gap-3">
                <Leg cor="bg-success" t={`até ${dados.config.amarelo - 1} dias`} />
                <Leg cor="bg-warning" t={`${dados.config.amarelo} a ${dados.config.vermelho - 1}`} />
                <Leg cor="bg-danger" t={`${dados.config.vermelho}+`} />
                <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-success" /> concluída</span>
                <span>Clique numa célula para atualizar</span>
              </span>
            }
          >
            <div className="overflow-auto" style={{ maxHeight: 720 }}>
              <table className="w-full border-separate border-spacing-0 text-[12.5px]">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr>
                    <th className="sticky left-0 z-20 min-w-[240px] bg-card px-2 py-2 text-left font-semibold text-muted">Obra</th>
                    {ETAPAS.map((e, i) => (
                      <th key={e.k} className="px-1 py-2 text-center font-semibold text-muted" title={e.r}>
                        <span className="block text-[10.5px] text-muted/70">{i + 1}</span>
                        <span className="block whitespace-nowrap text-[11px]">{CURTO[e.k]}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhas.map(({ o, ea }) => (
                    <tr key={o.id} className="group">
                      <td className="sticky left-0 z-[1] border-t border-line bg-card px-2 py-1.5 group-hover:bg-elevated">
                        <button onClick={() => setObraAberta(o.id)} className="block max-w-[260px] text-left hover:text-brand">
                          <span className="block truncate font-semibold">{nomeObra(o)}</span>
                          <span className="flex items-center gap-1.5 text-[11.5px] text-muted"><StatusBadge s={o.status} /> {o.enc}</span>
                        </button>
                      </td>
                      {ETAPAS.map((e) => {
                        const r = ix?.etapas.get(o.id)?.get(e.k);
                        const atual = ea.etapa?.k === e.k;
                        const feito = r?.s === 'CONCLUIDO';
                        const na = r?.s === 'NA';
                        const dias = atual ? ea.dias : 0;
                        const cor = atual ? corDias(dias, dados.config) : null;
                        return (
                          <td key={e.k} className="border-t border-line px-1 py-1.5 text-center group-hover:bg-elevated/60">
                            <button
                              onClick={() => setCel({ o, e: e.k })}
                              title={`${e.r}: ${ROTULO_ST_ETAPA[r?.s ?? 'PENDENTE']}${r?.data ? ' em ' + r.data : ''}${r?.resp ? ' · ' + r.resp : ''}`}
                              className={cn(
                                'mx-auto grid h-7 w-10 place-items-center rounded-lg text-[11.5px] font-semibold tabular transition-transform hover:scale-110',
                                feito && 'bg-success/15 text-success',
                                na && 'bg-elevated text-muted',
                                atual && o.status !== 'ENCERRADA' && cor === 'verde' && 'bg-success text-white',
                                atual && o.status !== 'ENCERRADA' && cor === 'amarelo' && 'bg-warning text-white',
                                atual && o.status !== 'ENCERRADA' && cor === 'vermelho' && 'bg-danger text-white',
                                !feito && !na && !atual && (r?.s === 'ANDAMENTO' ? 'bg-info/15 text-info' : 'bg-[var(--vg-track)] text-muted/60'),
                              )}
                            >
                              {feito ? <Check className="h-3.5 w-3.5" /> : na ? <Minus className="h-3.5 w-3.5" /> : atual && o.status !== 'ENCERRADA' ? dias : '·'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>
        )}
      </EstadoHab>
      <Dialog open={!!cel} onClose={() => setCel(null)} title={cel ? nomeObra(cel.o) : ''} description="Atualize o status, a data e o responsável da etapa." size="lg">
        {cel && <EtapaEditor key={cel.o.id + cel.e} o={cel.o} e={cel.e} onSalvo={() => setCel(null)} />}
      </Dialog>
      <Dialog
        open={!!cfg}
        onClose={() => setCfg(null)}
        title="Cores por dias parados"
        size="sm"
        footer={
          <Button
            variant="brand"
            onClick={async () => {
              try {
                await acoes.salvarConfig(cfg!);
                toast({ tipo: 'sucesso', titulo: 'Cores atualizadas' });
                setCfg(null);
              } catch (e) {
                toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
              }
            }}
          >
            <Save className="h-4 w-4" /> Salvar
          </Button>
        }
      >
        {cfg && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Amarelo a partir de (dias)"><Input type="number" value={cfg.amarelo} onChange={(e) => setCfg({ ...cfg, amarelo: Number(e.target.value) })} /></Field>
            <Field label="Vermelho a partir de (dias)"><Input type="number" value={cfg.vermelho} onChange={(e) => setCfg({ ...cfg, vermelho: Number(e.target.value) })} /></Field>
          </div>
        )}
      </Dialog>
      <ObraDetalhe id={obraAberta} fechar={() => setObraAberta(null)} />
    </>
  );
}

const Leg = ({ cor, t }: { cor: string; t: string }) => (
  <span className="inline-flex items-center gap-1">
    <span className={cn('h-2.5 w-2.5 rounded-sm', cor)} /> {t}
  </span>
);
