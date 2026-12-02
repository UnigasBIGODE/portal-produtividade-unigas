import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlarmClock, BadgeDollarSign, Building2, ClipboardX, HandCoins, PlugZap } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { fmtDataHora, fmtInt, fmtP } from '@/lib/utils';
import { ETAPAS_BM, MOTIVOS_NAO_LIGACAO, ROTULO_STATUS, STATUS_OBRA, nomeEnc } from '@/lib/habitado/tipos';
import { avancoTotal, ligacoesPorMes, nomeMeta, nomeObra, precisamAtencao, semLancamentoNaSemana, situacaoBM, passouPrazoSemanal } from '@/lib/habitado/calculos';
import { KpiCard } from '@/components/KpiCard';
import { ChartCard } from '@/components/ChartCard';
import { BMsEtapaChart, BarrasSimples, LigacoesMesChart } from '@/components/charts/HabGraficos';
import { Badge, Button, PageHeader } from '@/components/ui';
import { AvisoSimulacao, BotoesExportar, ChipDias, EstadoHab, FiltrosHabitado, VerComo, rotuloMes } from './comum';
import { ObraDetalhe } from './ObraDetalhe';

export default function DashboardHab() {
  useTitulo('Habitado');
  const { dados, ix, obras, f, setF, hoje, podeValores, bruto } = useHab();
  const navigate = useNavigate();
  const [obraAberta, setObraAberta] = useState<string | null>(null);
  const ano = Number(f.mes.slice(0, 4));
  const ids = useMemo(() => new Set(obras.map((o) => o.id)), [obras]);

  const calc = useMemo(() => {
    if (!dados || !ix) return null;
    const bms = dados.bms.filter((b) => b.o && ids.has(b.o));
    const sit = bms.map((b) => ({ b, s: situacaoBM(b, ix, hoje) }));
    const regioes = f.regiao ? [f.regiao] : (['INTERIOR', 'VALE'] as const).slice();
    const lig = ligacoesPorMes(dados.metas, dados.dias.filter((d) => ids.has(d.o)), dados.ligacoes.filter((l) => ids.has(l.o)), ix.obra, [...regioes], ano);
    const mes = lig.find((x) => x.mes === f.mes);
    const naoRealizadas = new Map<string, number>();
    dados.ligacoes.filter((l) => ids.has(l.o) && l.d.startsWith(f.mes)).forEach((l) => Object.entries(l.motivos).forEach(([k, v]) => naoRealizadas.set(k, (naoRealizadas.get(k) ?? 0) + (v ?? 0))));
    const andamento = obras.filter((o) => o.status === 'EM_INFRA' || o.status === 'LIGACAO').map((o) => ({ o, v: avancoTotal(o, ix) }));
    // % de BMs enviados até o 5º dia útil (entre os que têm data de envio e competência)
    const comPrazo = sit.filter((x) => x.s.enviadoNoPrazo !== null);
    return {
      sit,
      lig,
      mes,
      foraPrazo: sit.filter((x) => x.s.foraPrazo).length,
      aguardandoAprov: sit.filter((x) => x.b.etapa === 'ENVIADO').reduce((a, x) => a + (x.b.realizado ?? 0), 0),
      qtdAguardando: sit.filter((x) => x.b.etapa === 'ENVIADO').length,
      aCobrar: sit.filter((x) => x.b.etapa !== 'PAGO').reduce((a, x) => a + (x.b.aCobrar ?? 0), 0),
      noPrazoPct: comPrazo.length ? (comPrazo.filter((x) => x.s.enviadoNoPrazo).length / comPrazo.length) * 100 : null,
      semLanc: obras.filter((o) => semLancamentoNaSemana(o, ix, hoje)),
      porEtapa: ETAPAS_BM.map((e) => ({ chave: e.k, rotulo: e.r.replace(/ \(.*\)/, '').replace('BM ', ''), qtd: sit.filter((x) => x.b.etapa === e.k).length, valor: sit.filter((x) => x.b.etapa === e.k).reduce((a, x) => a + (x.b.realizado ?? 0), 0) })),
      andamento,
      motivos: MOTIVOS_NAO_LIGACAO.map((m) => ({ chave: m, rotulo: m, v: naoRealizadas.get(m) ?? 0 })),
      atencao: precisamAtencao(obras, bms, ix, dados.config, hoje, new Date()),
    };
  }, [dados, ix, ids, obras, f.regiao, f.mes, ano, hoje]);

  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Prédios"
        title="Dashboard"
        subtitle={bruto?.importacao ? `Cronograma carregado em ${fmtDataHora(bruto.importacao.em)} por ${bruto.importacao.por}` : 'Onde cada obra está, o avanço em campo e cada BM'}
        actions={
          <>
            <VerComo />
            {calc && (
              <BotoesExportar
                nome={`habitado-dashboard-${f.mes}`}
                abas={() => [
                  { nome: 'Obras', linhas: obras.map((o) => ({ Obra: nomeObra(o), Município: o.municipio, Região: o.regiao, Encarregado: nomeEnc(o.enc), Tipologia: o.tipologia, UDAs: o.udas, Status: ROTULO_STATUS[o.status] })) },
                  { nome: 'Ligações', linhas: calc.lig.map((x) => ({ Mês: x.rotulo, [nomeMeta(x.rotuloMeta)]: x.bp, 'Meta Unigás (+15%)': x.meta, 'Programado (cronograma)': x.progCrono ?? x.programado, 'Realizado (lançado no portal)': x.lancado })) },
                  { nome: 'Atenção', linhas: calc.atencao.map((a) => ({ Obra: nomeObra(ix?.obra.get(a.o)), Item: a.titulo, Detalhe: a.detalhe, Dias: a.dias, Responsável: a.resp })) },
                ]}
              />
            )}
          </>
        }
      />
      <EstadoHab>
        <div className="no-print mb-6">
          <FiltrosHabitado />
        </div>
        {calc && dados && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <KpiCard
                vidro
                indice={0}
                label="Obras no filtro"
                numero={obras.length}
                icon={<Building2 className="h-4 w-4" />}
                hint={
                  <span className="flex flex-wrap gap-1">
                    {STATUS_OBRA.map((s) => ({ s, n: obras.filter((o) => o.status === s.v).length })).filter((x) => x.n).map((x) => (
                      <button key={x.s.v} onClick={() => setF({ status: f.status === x.s.v ? '' : x.s.v })} className="rounded-full bg-elevated px-2 py-0.5 text-[11.5px] hover:text-brand">
                        {x.s.r} <b>{x.n}</b>
                      </button>
                    ))}
                  </span>
                }
              />
              <KpiCard
                vidro
                indice={1}
                destaque={calc.foraPrazo > 0}
                tom={calc.foraPrazo ? 'danger' : 'neutral'}
                label="BMs fora do prazo (5º dia útil)"
                numero={calc.foraPrazo}
                icon={<AlarmClock className="h-4 w-4" />}
                onClick={() => navigate('/habitado/medicao')}
                hint={calc.noPrazoPct !== null ? `${fmtP(calc.noPrazoPct)} dos BMs com data foram enviados no prazo` : 'Prazo calculado pela competência ou pela data de infra finalizada'}
              />
              <KpiCard
                vidro
                indice={2}
                label={`Ligações realizadas em ${rotuloMes(f.mes)}`}
                numero={calc.mes?.lancado ?? 0}
                icon={<PlugZap className="h-4 w-4" />}
                barra={calc.mes?.meta ? { valor: Math.min(100, ((calc.mes.lancado ?? 0) / calc.mes.meta) * 100), meta: calc.mes.bp ? (calc.mes.bp / calc.mes.meta) * 100 : undefined } : undefined}
                hint={`Lançadas no portal · programado (cronograma) ${fmtInt(calc.mes?.progCrono ?? calc.mes?.programado ?? 0)}${calc.mes?.bp ? ` · ${nomeMeta(calc.mes.rotuloMeta)} ${fmtInt(calc.mes.bp)} · meta Unigás ${fmtInt(calc.mes.meta)}` : ' · sem meta'}`}
              />
              {podeValores && (
                <>
                  <KpiCard vidro indice={3} label="Valor de BM aguardando aprovação" numero={calc.aguardandoAprov} prefixo="R$ " icon={<BadgeDollarSign className="h-4 w-4" />} hint={`${calc.qtdAguardando} BMs enviados à Comgás`} onClick={() => navigate('/habitado/medicao')} />
                  <KpiCard vidro indice={4} label="Valor a cobrar pendente" numero={calc.aCobrar} prefixo="R$ " icon={<HandCoins className="h-4 w-4" />} hint="Itens a cobrar depois (aba Pagar Débito)" />
                </>
              )}
              <KpiCard
                vidro
                indice={5}
                tom={calc.semLanc.length ? 'brand' : 'neutral'}
                label="Obras sem lançamento na semana"
                numero={calc.semLanc.length}
                icon={<ClipboardX className="h-4 w-4" />}
                hint={calc.semLanc.length ? `${passouPrazoSemanal(new Date()) ? 'Prazo de sexta 12h vencido' : 'Prazo: sexta até 12h'} · ${calc.semLanc.slice(0, 3).map((o) => o.endereco).join(', ')}${calc.semLanc.length > 3 ? '…' : ''}` : 'Todas as obras em infra lançaram'}
              />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-2">
              <ChartCard title={`Ligações por mês × meta · ${ano}`} description="Programado = número ao lado do BP no cronograma (soma das ligações programadas) · realizado = lançado no portal · clique num mês">
                <LigacoesMesChart pontos={calc.lig} mesAtivo={f.mes} onClick={(m) => setF({ mes: m })} />
              </ChartCard>
              <ChartCard title="BMs por etapa" description={podeValores ? 'Quantidade e valor realizado' : 'Quantidade'}>
                <BMsEtapaChart pontos={calc.porEtapa} comValor={podeValores} onClick={() => navigate('/habitado/medicao')} />
              </ChartCard>
              <ChartCard title="Avanço das obras em andamento" description="Média dos grupos lançados pelos encarregados (v1)">
                {calc.andamento.length ? (
                  <BarrasSimples nome="Avanço" sufixo="%" pontos={calc.andamento.sort((a, b) => (b.v ?? -1) - (a.v ?? -1)).map((x) => ({ chave: x.o.id, rotulo: `${x.o.endereco}, ${x.o.numero}`, v: Math.round(x.v ?? 0) }))} onClick={setObraAberta} />
                ) : (
                  <p className="py-10 text-center text-[13px] text-muted">Nenhuma obra em infra ou ligação no filtro.</p>
                )}
              </ChartCard>
              <ChartCard title={`Ligações não realizadas por motivo · ${rotuloMes(f.mes)}`} description="Lançado pela ligação (José Rafael)">
                {calc.motivos.some((m) => m.v) ? <BarrasSimples nome="Não realizadas" pontos={calc.motivos} altura={240} /> : <p className="py-10 text-center text-[13px] text-muted">Nenhum lançamento de ligação não realizada no mês.</p>}
              </ChartCard>
            </div>

            <ChartCard className="mt-6" title={`Precisam de atenção (${calc.atencao.length})`} description="Ordenado por dias parados: etapas, BMs e lançamentos" acao={<Button size="sm" variant="ghost" onClick={() => navigate('/habitado/alertas')}>Ver todos</Button>}>
              <ListaAtencao itens={calc.atencao.slice(0, 12)} abrir={setObraAberta} />
            </ChartCard>
          </>
        )}
      </EstadoHab>
      <ObraDetalhe id={obraAberta} fechar={() => setObraAberta(null)} />
    </>
  );
}

export function ListaAtencao({ itens, abrir }: { itens: ReturnType<typeof precisamAtencao>; abrir: (id: string) => void }) {
  const { ix } = useHab();
  if (!itens.length) return <p className="py-8 text-center text-[13px] text-muted">Nada parado além do limite. 👍</p>;
  return (
    <div className="divide-y divide-line">
      {itens.map((a, i) => {
        const o = ix?.obra.get(a.o);
        return (
          <button key={i} onClick={() => abrir(a.o)} className="flex w-full flex-wrap items-center gap-3 py-2.5 text-left hover:bg-elevated/60">
            <ChipDias dias={a.dias} cor={a.cor} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold">{nomeObra(o)} <span className="font-normal text-muted">· {o?.municipio}</span></span>
              <span className="block truncate text-[12.5px] text-muted">{a.titulo} · {a.detalhe}</span>
            </span>
            <Badge>{a.tipo === 'ETAPA' ? 'Etapa' : a.tipo === 'BM' ? 'BM' : a.tipo === 'COBRANCA' ? 'Cobrança' : 'Lançamento'}</Badge>
            <span className="w-40 truncate text-right text-[12.5px] text-muted">{a.resp}</span>
          </button>
        );
      })}
    </div>
  );
}
