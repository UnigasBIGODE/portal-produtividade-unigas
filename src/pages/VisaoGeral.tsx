import { useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion } from 'framer-motion';
import { BadgeDollarSign, CircleCheck, CircleX, ClipboardList, Download, PiggyBank, Receipt, TrendingDown, Upload, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { useTitulo } from '@/hooks/queries';
import { mensagemErro } from '@/lib/api';
import { agrupar, calcular, custosPorContrato, porGasista, resumir, type Resumo } from '@/lib/motor';
import { chaveFaixa, faixas, fmtD, resolverGran, ROTULO_GRAN, type Granularidade } from '@/lib/datas';
import { fmtBRL, fmtDataHora, fmtInt, fmtP, ok, primeiroNome } from '@/lib/utils';
import { exportarConsolidado } from '@/lib/consolidado';
import { Button, Card, EmptyState, ErrorState, Select, Skeleton } from '@/components/ui';
import { KpiCard, KpiSkeleton } from '@/components/KpiCard';
import { FiltrosGlobais } from '@/components/FiltrosGlobais';
import { Alternador, ChartCard } from '@/components/ChartCard';
import { BarrasHorizontais, CustosChart, EficienciaChart, EvolucaoChart, ResultadoChart, type Modo, type PontoEvolucao, type PontoResultado } from '@/components/charts/Graficos';
import { useToast } from '@/components/Toast';
import { CONTRATOS } from '@/lib/types';

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

const MODOS_VOL = [{ v: 'v' as Modo, r: 'Volume' }, { v: 'p' as Modo, r: '%' }];

export function SeletorGran({ valor, onChange, de, ate }: { valor: Granularidade; onChange: (g: Granularidade) => void; de: string; ate: string }) {
  return (
    <Select className="h-8 w-auto rounded-full pl-3 text-[12px]" value={valor} onChange={(e) => onChange(e.target.value as Granularidade)} aria-label="Agrupar por">
      <option value="auto">Automático ({ROTULO_GRAN[resolverGran('auto', de, ate)]})</option>
      <option value="dia">Por dia</option>
      <option value="semana">Por semana</option>
      <option value="mes">Por mês</option>
      <option value="ciclo">Por ciclo</option>
    </Select>
  );
}

/** Variação em relação ao período anterior: valor e cor. */
function variacao(atual: number, antes: number | undefined, tipo: 'rel' | 'pp') {
  if (!ok(atual) || antes === undefined || !ok(antes)) return null;
  if (tipo === 'pp') return Math.round((atual - antes) * 10) / 10;
  if (!antes) return null;
  return Math.round(((atual - antes) / antes) * 1000) / 10;
}

export default function VisaoGeral() {
  useTitulo('Visão geral');
  const { usuario, config, isAdmin } = useAuth();
  const { f, setF, alternar, detalharPeriodo, w, gran, setGran, dados, recorte, resumo: k, anterior, carregando, erro, recarregar } = useFiltros();
  const toast = useToast();
  const [modoEvo, setModoEvo] = useState<Modo>('v');
  const [modoCusto, setModoCusto] = useState<Modo>('v');
  const [modoGas, setModoGas] = useState<Modo>('v');
  const [linhaGas, setLinhaGas] = useState<'custo' | 'meta'>('custo');
  const [todosGas, setTodosGas] = useState(false);
  const [modoSeg, setModoSeg] = useState<Modo>('v');
  const [modoTop, setModoTop] = useState<Modo>('v');
  const [dimTop, setDimTop] = useState<'ci' | 't'>('ci');
  const [exportando, setExportando] = useState(false);
  const dia = config?.cicloDia ?? 16;
  const contratos = usuario?.contratos ?? CONTRATOS;

  const graficos = useMemo(() => {
    if (!dados || !recorte) return null;
    const g = resolverGran(gran, w.de, w.ate);
    const fx = faixas(w.de, w.ate, g, dia);
    const idx = new Map(fx.map((x, i) => [x.chave, i]));
    const pts: PontoEvolucao[] = fx.map((faixa) => ({ faixa, INTERIOR: { e: 0, n: 0 }, VALE: { e: 0, n: 0 } }));
    const semContrato = calcular(dados, f, w, { c: true });
    for (const n of semContrato.nf) {
      const i = idx.get(chaveFaixa(n.d, g, dia));
      if (i === undefined) continue;
      n.s === 'EXEC' ? pts[i][n.c].e++ : pts[i][n.c].n++;
    }
    const custos = custosPorContrato(semContrato);
    const gas = porGasista(recorte).sort((a, b) => b.t - a.t || b.tot - a.tot);
    const seg = agrupar(calcular(dados, f, w, { sg: true }).nf, 'sg').sort((a, b) => b.t - a.t);
    const top = agrupar(calcular(dados, f, w, dimTop === 'ci' ? { ci: true } : { t: true }).nf, dimTop).sort((a, b) => b.t - a.t).slice(0, 15);
    // receita x custo por segmento (o custo de cada gasista é rateado pelas notas dele no segmento)
    const resultado: PontoResultado[] = seg.map((x) => {
      const r = resumir(calcular(dados, { ...f, sg: x.chave }, w));
      return { chave: x.chave, receita: r.receita, custo: r.tot, margem: r.receita - r.tot, exec: r.nsE, semPreco: r.semPreco };
    });
    return { g, pts, custos, gas, seg, top, resultado, ultimaFaixa: fx.length };
  }, [dados, recorte, f, w, gran, dia, dimTop]);

  // entrada em cascata dos painéis
  const palco = useRef<HTMLDivElement>(null);
  const pronto = !!k;
  useGSAP(
    () => {
      if (!pronto || window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('leve')) return;
      gsap.timeline({ defaults: { ease: 'power3.out' } }).from('[data-vg-entra]', { y: 18, opacity: 0, stagger: 0.045, duration: 0.5, clearProps: 'transform,opacity' }, 0.035);
    },
    { scope: palco, dependencies: [pronto] },
  );

  const ant: Resumo | undefined = anterior?.resumo;
  const rotuloAnt = anterior ? `vs ${fmtD(anterior.w.de)} a ${fmtD(anterior.w.ate)}` : '';
  const ult = config?.ultimaImportacao;
  const semDados = !!dados && dados.notas.length === 0 && dados.custos.length === 0;

  return (
    <div ref={palco}>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-brand">
            {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
          </p>
          <h1 className="vg-titulo mt-2">
            {saudacao()}, <span className="text-brand">{primeiroNome(usuario?.nome ?? '')}</span>
          </h1>
          <p className="mt-2 text-[13px] font-medium text-[var(--vg-muted)]">
            {ult ? <>Última importação em {fmtDataHora(ult.data)} · {ult.arquivo}</> : 'Nenhuma importação registrada ainda'}
            {usuario && usuario.contratos.length === 1 && <> · Contrato: {usuario.contratos[0]}</>}
          </p>
        </div>
        <Button
          variant="secondary"
          loading={exportando}
          disabled={!dados || semDados}
          onClick={async () => {
            if (!dados) return;
            setExportando(true);
            try {
              const n = await exportarConsolidado(dados, f, w, gran, dia);
              toast({ tipo: 'sucesso', titulo: 'Planilha gerada', descricao: `${n.toLocaleString('pt-BR')} linhas no consolidado, com os filtros atuais.` });
            } catch (e) {
              toast({ tipo: 'erro', titulo: 'Não foi possível exportar', descricao: mensagemErro(e) });
            } finally {
              setExportando(false);
            }
          }}
        >
          <Download className="h-4 w-4" /> Exportar consolidado
        </Button>
      </header>

      <motion.div className="mb-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
        <FiltrosGlobais />
      </motion.div>

      {erro && !dados ? (
        <Card>
          <ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} />
        </Card>
      ) : semDados ? (
        <Card className="p-2">
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="Nenhuma nota neste período"
            description={config?.dataMin ? `Há dados de ${fmtD(config.dataMin)} a ${fmtD(config.dataMax)}. Ajuste o período acima.` : 'Ainda não há dados importados.'}
            action={
              isAdmin ? (
                <Link to="/admin/importar">
                  <Button variant="brand"><Upload className="h-4 w-4" /> Importar planilhas</Button>
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <section aria-label="Indicadores" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {!k ? (
              Array.from({ length: 5 }).map((_, i) => <KpiSkeleton key={i} />)
            ) : (
              <>
                <KpiCard
                  vidro
                  indice={0}
                  label="Total de ordens"
                  numero={k.total}
                  icon={<ClipboardList className="h-4 w-4" />}
                  barra={{ valor: k.total ? (k.interior / k.total) * 100 : 0, cor: 'bg-fg/70' }}
                  delta={variacao(k.total, ant?.total, 'rel')}
                  deltaSufixo={`% ${rotuloAnt}`}
                  hint={<span>INTERIOR <b className="text-[var(--vg-ink)]">{fmtInt(k.interior)}</b> · VALE <b className="text-[var(--vg-ink)]">{fmtInt(k.vale)}</b></span>}
                />
                <KpiCard
                  vidro
                  indice={1}
                  label="Executadas (EXEC)"
                  numero={k.exec}
                  icon={<CircleCheck className="h-4 w-4" />}
                  tom="success"
                  barra={{ valor: ok(k.taxaExec) ? k.taxaExec : 0, cor: 'bg-success' }}
                  delta={variacao(k.taxaExec, ant?.taxaExec, 'pp')}
                  deltaSufixo={`p.p. ${rotuloAnt}`}
                  hint={<span>Taxa de execução <b className="text-[var(--vg-ink)]">{fmtP(k.taxaExec)}</b></span>}
                />
                <KpiCard
                  vidro
                  indice={2}
                  label="Não executadas (NEXEC)"
                  numero={k.nexec}
                  icon={<CircleX className="h-4 w-4" />}
                  tom="danger"
                  barra={{ valor: ok(k.taxaNexec) ? k.taxaNexec : 0, cor: 'bg-brand', meta: config?.metaNexecPct }}
                  delta={variacao(k.taxaNexec, ant?.taxaNexec, 'pp')}
                  deltaBom={ant ? k.taxaNexec <= ant.taxaNexec : undefined}
                  deltaSufixo={`p.p. ${rotuloAnt}`}
                  hint={
                    <span className="leading-snug">
                      Taxa <b className="text-[var(--vg-ink)]">{fmtP(k.taxaNexec)}</b>
                      {k.segOfensor && <> · maior ofensor <b className="text-[var(--vg-ink)]">{k.segOfensor[0]}</b></>}
                      {k.motivoOfensor && <> · {k.motivoOfensor[0].toLowerCase()}</>}
                    </span>
                  }
                />
                <KpiCard
                  vidro
                  indice={3}
                  label="Custo operacional no período"
                  numero={k.tot}
                  casas={2}
                  prefixo="R$ "
                  icon={<Wallet className="h-4 w-4" />}
                  delta={variacao(k.tot, ant?.tot, 'rel')}
                  deltaBom={ant ? k.tot <= ant.tot : undefined}
                  deltaSufixo={`% ${rotuloAnt}`}
                  hint={<span>Médio por gasista <b className="text-[var(--vg-ink)]">{fmtBRL(k.custoMedio)}</b></span>}
                />
                <KpiCard
                  vidro
                  destaque
                  indice={4}
                  label="Custo por nota executada"
                  numero={ok(k.custoPorExec) ? k.custoPorExec : null}
                  casas={2}
                  prefixo="R$ "
                  icon={<Receipt className="h-4 w-4" />}
                  barra={{ valor: ok(k.atingimento) ? Math.min(100, k.atingimento) : 0, cor: 'bg-white' }}
                  delta={variacao(k.custoPorExec, ant?.custoPorExec, 'rel')}
                  deltaBom={ant ? k.custoPorExec <= ant.custoPorExec : undefined}
                  deltaSufixo="%"
                  hint={
                    <span className="leading-snug">
                      Absorvido por NEXEC <b className="text-white">{fmtBRL(k.custoNexec)}</b> · Meta CI <b className="text-white">{ok(k.atingimento) ? fmtP(k.atingimento) : 'sem meta'}</b>
                    </span>
                  }
                />
              </>
            )}
          </section>
          <p className="mt-3 text-[12px] text-[var(--vg-muted)]">
            Custos e Meta CI são rateados pelos dias do período dentro da vigência de cada lançamento. Com filtros de seguimento, município, tipo ou busca, o custo de cada gasista é rateado pela parte das notas dele no filtro.
          </p>

          {k && (
            <section aria-label="Resultado" className="mt-6">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">Resultado</p>
                  <h2 className="text-[20px] font-bold tracking-tight">Receita Comgás × custo operacional</h2>
                </div>
                {k.semPreco > 0 && (
                  <p className="text-[12.5px] text-warning">
                    {fmtInt(k.semPreco)} notas com serviço ou tipo sem preço ({k.tiposSemPreco.size} itens) — ficam fora da receita, total ou em parte
                    {isAdmin && <> · <Link to="/admin/precos" className="font-semibold underline">cadastrar preços</Link></>}
                  </p>
                )}
              </div>
              {!dados?.precos.length ? (
                <Card className="p-2">
                  <EmptyState
                    icon={<BadgeDollarSign className="h-5 w-5" />}
                    title="Cadastre os preços da Comgás para ver a receita"
                    description="Com o valor pago por tipo de serviço, o painel calcula a receita das notas EXEC, a margem sobre o custo e quanto ficou sem receber nas NEXEC."
                    action={isAdmin ? <Link to="/admin/precos"><Button variant="brand"><BadgeDollarSign className="h-4 w-4" /> Cadastrar preços</Button></Link> : undefined}
                  />
                </Card>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <KpiCard vidro indice={5} label="Receita (notas EXEC)" numero={k.receita} casas={2} prefixo="R$ " icon={<BadgeDollarSign className="h-4 w-4" />} tom="success"
                      delta={variacao(k.receita, ant?.receita, 'rel')} deltaSufixo={`% ${rotuloAnt}`}
                      hint={<span>Média por EXEC <b className="text-[var(--vg-ink)]">{fmtBRL(k.nsE ? k.receita / k.nsE : NaN)}</b></span>} />
                    <KpiCard vidro indice={6} label="Margem (receita − custo)" numero={k.margem} casas={2} prefixo="R$ " icon={<PiggyBank className="h-4 w-4" />} tom={k.margem >= 0 ? 'success' : 'danger'}
                      barra={{ valor: ok(k.margemPct) ? Math.max(0, Math.min(100, k.margemPct)) : 0, cor: k.margem >= 0 ? 'bg-success' : 'bg-danger' }}
                      delta={variacao(k.margem, ant?.margem, 'rel')} deltaSufixo={`% ${rotuloAnt}`}
                      hint={<span>Margem de <b className="text-[var(--vg-ink)]">{fmtP(k.margemPct)}</b> sobre a receita</span>} />
                    <KpiCard vidro indice={7} label="Receita não realizada (NEXEC)" numero={k.receitaPerdida} casas={2} prefixo="R$ " icon={<TrendingDown className="h-4 w-4" />} tom="danger"
                      delta={variacao(k.receitaPerdida, ant?.receitaPerdida, 'rel')} deltaBom={ant ? k.receitaPerdida <= ant.receitaPerdida : undefined} deltaSufixo={`% ${rotuloAnt}`}
                      hint={<span>O que as {fmtInt(k.nsN)} NEXEC teriam gerado</span>} />
                  </div>
                  <div className="mt-4">
                    <ChartCard title="Receita, custo e margem por segmento" description="Clique numa barra para filtrar o segmento" carregando={!graficos}>
                      {graficos && <ResultadoChart pontos={graficos.resultado} ativo={f.sg !== 'all' ? f.sg : null} onClick={(s) => alternar('sg', s)} />}
                    </ChartCard>
                  </div>
                </>
              )}
            </section>
          )}

          <section className="mt-6 grid gap-4 xl:grid-cols-5">
            <ChartCard
              className="xl:col-span-3"
              title="Evolução por período e contrato"
              description={graficos ? `EXEC e NEXEC por ${ROTULO_GRAN[graficos.g]} · clique numa barra para filtrar` : undefined}
              carregando={!graficos}
              acao={
                <>
                  <SeletorGran valor={gran} onChange={setGran} de={w.de} ate={w.ate} />
                  <Alternador valor={modoEvo} onChange={setModoEvo} opcoes={MODOS_VOL} rotulo="Volume ou percentual" />
                </>
              }
            >
              {graficos && <EvolucaoChart pontos={graficos.pts} modo={modoEvo} contratos={f.c === 'all' ? contratos : [f.c]} onClick={(fx, c) => detalharPeriodo(fx.de, fx.ate, c as typeof f.c)} />}
            </ChartCard>
            <ChartCard
              className="xl:col-span-2"
              atraso={0.06}
              title="Composição de custos por contrato"
              description="Salário, combustível, pedágio e outras despesas"
              carregando={!graficos}
              acao={<Alternador valor={modoCusto} onChange={setModoCusto} opcoes={[{ v: 'v', r: 'R$' }, { v: 'p', r: '%' }]} rotulo="Valores ou percentual" />}
            >
              {graficos &&
                (graficos.custos.INTERIOR.tot + graficos.custos.VALE.tot > 0 ? (
                  <CustosChart agg={graficos.custos} modo={modoCusto} contratos={contratos} ativo={f.c} onClick={(c) => alternar('c', c as typeof f.c)} />
                ) : (
                  <EmptyState icon={<Wallet className="h-5 w-5" />} title="Sem custos neste período" description={isAdmin ? 'Lance os custos em Administração › Custos.' : 'Os custos ainda não foram lançados.'} />
                ))}
            </ChartCard>
          </section>

          <section className="mt-4">
            <ChartCard
              atraso={0.1}
              title="Eficiência vs. custo por gasista"
              description={graficos ? `${todosGas ? graficos.gas.length : Math.min(25, graficos.gas.length)} de ${graficos.gas.length} gasistas · clique para filtrar` : undefined}
              carregando={!graficos}
              acao={
                <>
                  <Select className="h-8 w-auto rounded-full pl-3 text-[12px]" value={linhaGas} onChange={(e) => setLinhaGas(e.target.value as 'custo' | 'meta')} aria-label="Linha do gráfico">
                    <option value="custo">Linha: custo por EXEC</option>
                    <option value="meta">Linha: Meta CI</option>
                  </Select>
                  <Select className="h-8 w-auto rounded-full pl-3 text-[12px]" value={todosGas ? 'todos' : 'top'} onChange={(e) => setTodosGas(e.target.value === 'todos')} aria-label="Quantidade de gasistas">
                    <option value="top">Top 25 por volume</option>
                    <option value="todos">Todos os gasistas</option>
                  </Select>
                  <Alternador valor={modoGas} onChange={setModoGas} opcoes={MODOS_VOL} rotulo="Volume ou percentual" />
                </>
              }
            >
              {graficos && (graficos.gas.length ? <EficienciaChart linhas={todosGas ? graficos.gas : graficos.gas.slice(0, 25)} modo={modoGas} linha={linhaGas} ativo={f.g} onClick={(g) => alternar('g', g)} /> : <EmptyState title="Sem gasistas no recorte" />)}
            </ChartCard>
          </section>

          <section className="mt-4 grid gap-4 xl:grid-cols-2">
            <ChartCard atraso={0.14} title="Desempenho por seguimento" description="EXEC vs. NEXEC · clique para filtrar" carregando={!graficos} acao={<Alternador valor={modoSeg} onChange={setModoSeg} opcoes={MODOS_VOL} rotulo="Volume ou percentual" />}>
              {graficos && <BarrasHorizontais grupos={graficos.seg} modo={modoSeg} ativo={f.sg !== 'all' ? f.sg : null} onClick={(s) => alternar('sg', s)} rotulo="Notas por seguimento" />}
            </ChartCard>
            <ChartCard
              atraso={0.18}
              title={`Top 15 ${dimTop === 'ci' ? 'municípios' : 'tipos de serviço'}`}
              description="Ordenado pelo volume total"
              carregando={!graficos}
              acao={
                <>
                  <Select className="h-8 w-auto rounded-full pl-3 text-[12px]" value={dimTop} onChange={(e) => setDimTop(e.target.value as 'ci' | 't')} aria-label="Dimensão">
                    <option value="ci">Municípios</option>
                    <option value="t">Tipos de serviço</option>
                  </Select>
                  <Alternador valor={modoTop} onChange={setModoTop} opcoes={MODOS_VOL} rotulo="Volume ou percentual" />
                </>
              }
            >
              {graficos && (
                <BarrasHorizontais
                  grupos={graficos.top}
                  modo={modoTop}
                  ativo={dimTop === 'ci' ? (f.ci !== 'all' ? f.ci : null) : f.t}
                  onClick={(x) => (dimTop === 'ci' ? alternar('ci', x) : setF({ t: f.t === x ? null : x }))}
                  rotulo="Top 15"
                />
              )}
            </ChartCard>
          </section>
          {carregando && !dados && <Skeleton className="mt-4 h-40" />}
        </>
      )}
    </div>
  );
}
