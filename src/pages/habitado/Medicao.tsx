import { useMemo, useState } from 'react';
import { AlarmClock, BadgeDollarSign, HandCoins, Plus, Send } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { fmtD } from '@/lib/datas';
import { fmtBRL, fmtInt, fmtP } from '@/lib/utils';
import { ETAPAS_BM, type BM } from '@/lib/habitado/tipos';
import { nomeObra, ordemBM, situacaoBM } from '@/lib/habitado/calculos';
import { KpiCard } from '@/components/KpiCard';
import { ChartCard } from '@/components/ChartCard';
import { TabelaDados } from '@/components/TabelaDados';
import { BMsEtapaChart } from '@/components/charts/HabGraficos';
import { Badge, Button, PageHeader, Pills } from '@/components/ui';
import { AvisoSimulacao, BotoesExportar, ChipDias, EstadoHab, FiltrosHabitado, VerComo, rotuloMes } from './comum';
import { BMEditor, ObraDetalhe } from './ObraDetalhe';
import { corDias } from '@/lib/habitado/calculos';

export default function MedicaoHab() {
  useTitulo('Medição · Habitado');
  const { dados, ix, obras, hoje, podeValores, pode } = useHab();
  const [etapa, setEtapa] = useState<string>('abertos');
  const [bm, setBm] = useState<Partial<BM> | null>(null);
  const [obraAberta, setObraAberta] = useState<string | null>(null);
  const ids = useMemo(() => new Set(obras.map((o) => o.id)), [obras]);
  const lista = useMemo(() => {
    if (!dados || !ix) return [];
    return dados.bms.filter((b) => !b.o || ids.has(b.o)).map((b) => ({ b, s: situacaoBM(b, ix, hoje), o: ix.obra.get(b.o) }));
  }, [dados, ix, ids, hoje]);
  type L = (typeof lista)[number];
  const filtrada = lista.filter((x) => (etapa === 'todos' ? true : etapa === 'abertos' ? !['APROVADO', 'PAGO'].includes(x.b.etapa) : etapa === 'prazo' ? x.s.foraPrazo || x.s.cobrar : x.b.etapa === etapa));
  const comPrazo = lista.filter((x) => x.s.enviadoNoPrazo !== null);
  const soma = (f: (x: L) => number | null) => lista.reduce((a, x) => a + (f(x) ?? 0), 0);

  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Prioridade nº 1"
        title="Medição (BM)"
        subtitle="Nenhum BM pode passar do 5º dia útil do mês seguinte sem motivo registrado."
        actions={
          <>
            <VerComo />
            {pode('bm') && (
              <Button variant="brand" size="sm" onClick={() => setBm({ etapa: 'INFRA_FIM', datas: {} })}>
                <Plus className="h-4 w-4" /> Novo BM
              </Button>
            )}
            <BotoesExportar
              nome="habitado-bms"
              abas={() => [
                {
                  nome: 'BMs',
                  linhas: filtrada.map(({ b, s, o }) => ({
                    Obra: o ? nomeObra(o) : b.enderecoOrigem ?? '(sem vínculo)',
                    Competência: s.competencia,
                    Etapa: ETAPAS_BM.find((e) => e.k === b.etapa)?.r,
                    'Prazo (5º dia útil)': s.prazo ?? '',
                    'Fora do prazo': s.foraPrazo ? 'sim' : '',
                    'Dias parado': s.diasParado,
                    Responsável: b.resp,
                    ...(podeValores ? { Orçado: b.orcado, Realizado: b.realizado, Diferença: b.orcado != null && b.realizado != null ? b.realizado - b.orcado : '', 'A cobrar': b.aCobrar, 'Valor pago': b.valorPago } : {}),
                    Observação: b.obs,
                    Origem: b.origem,
                  })),
                },
              ]}
            />
          </>
        }
      />
      <EstadoHab>
        <div className="no-print mb-6">
          <FiltrosHabitado semMes semStatus />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard vidro indice={0} label="BMs fora do prazo" numero={lista.filter((x) => x.s.foraPrazo).length} tom="danger" destaque={lista.some((x) => x.s.foraPrazo)} icon={<AlarmClock className="h-4 w-4" />} onClick={() => setEtapa('prazo')} hint="Infra finalizada e não enviado até o 5º dia útil" />
          <KpiCard vidro indice={1} label="% enviados até o 5º dia útil" numero={comPrazo.length ? (comPrazo.filter((x) => x.s.enviadoNoPrazo).length / comPrazo.length) * 100 : null} casas={1} sufixo="%" icon={<Send className="h-4 w-4" />} hint={`${comPrazo.length} BMs com data de envio e competência`} />
          {podeValores && (
            <>
              <KpiCard vidro indice={2} label="Aguardando aprovação" numero={soma((x) => (x.b.etapa === 'ENVIADO' ? x.b.realizado : 0))} prefixo="R$ " icon={<BadgeDollarSign className="h-4 w-4" />} hint={`${lista.filter((x) => x.b.etapa === 'ENVIADO').length} enviados · ${lista.filter((x) => x.s.cobrar).length} há mais de 15 dias`} onClick={() => setEtapa('ENVIADO')} />
              <KpiCard vidro indice={3} label="A cobrar pendente" numero={soma((x) => (x.b.etapa !== 'PAGO' ? x.b.aCobrar : 0))} prefixo="R$ " icon={<HandCoins className="h-4 w-4" />} hint="Itens a cobrar depois" />
            </>
          )}
        </div>
        <ChartCard className="mt-6" title="BMs por etapa" description={podeValores ? 'Quantidade e valor realizado · clique para filtrar' : 'Quantidade · clique para filtrar'}>
          <BMsEtapaChart
            comValor={podeValores}
            onClick={setEtapa}
            pontos={ETAPAS_BM.map((e) => ({ chave: e.k, rotulo: e.r.replace(/ \(.*\)/, '').replace('BM ', ''), qtd: lista.filter((x) => x.b.etapa === e.k).length, valor: lista.filter((x) => x.b.etapa === e.k).reduce((a, x) => a + (x.b.realizado ?? 0), 0) }))}
          />
        </ChartCard>
        <ChartCard
          className="mt-6"
          title={`${filtrada.length} BMs`}
          description="Clique para abrir e mudar de etapa — cada mudança grava a data e reinicia a contagem de dias parados"
          acao={
            <Pills
              value={etapa}
              onChange={setEtapa}
              itens={[
                { value: 'abertos', label: 'Em aberto', count: lista.filter((x) => !['APROVADO', 'PAGO'].includes(x.b.etapa)).length },
                { value: 'prazo', label: 'Fora do prazo / cobrar', count: lista.filter((x) => x.s.foraPrazo || x.s.cobrar).length },
                { value: 'todos', label: 'Todos', count: lista.length },
              ]}
            />
          }
        >
          <TabelaDados<L>
            linhas={filtrada}
            chave={(x) => x.b.id}
            ordemInicial={{ k: 'dias', d: -1 }}
            alturaMax={640}
            colunas={[
              {
                k: 'obra',
                rotulo: 'Obra',
                valor: (x) => (x.o ? nomeObra(x.o) : x.b.enderecoOrigem ?? ''),
                celula: (x) => (
                  <button onClick={() => (x.o ? setObraAberta(x.o.id) : setBm(x.b))} className="max-w-[260px] text-left hover:text-brand">
                    <span className="block truncate font-semibold">{x.o ? nomeObra(x.o) : x.b.enderecoOrigem}</span>
                    <span className="block text-[12px] text-muted">{x.o ? x.o.municipio : <Badge tom="warning">sem vínculo</Badge>}</span>
                  </button>
                ),
              },
              { k: 'comp', rotulo: 'Competência', valor: (x) => x.s.competencia, celula: (x) => (x.s.competencia ? rotuloMes(x.s.competencia) : <span className="text-muted" title="Informe a competência ou a data de infra finalizada">—</span>) },
              { k: 'etapa', rotulo: 'Etapa', valor: (x) => ordemBM(x.b.etapa), celula: (x) => <button onClick={() => setBm(x.b)} className="text-left hover:text-brand">{ordemBM(x.b.etapa) + 1}. {ETAPAS_BM.find((e) => e.k === x.b.etapa)?.r}</button> },
              { k: 'prazo', rotulo: 'Prazo', valor: (x) => x.s.prazo ?? '', celula: (x) => (x.s.foraPrazo ? <Badge tom="danger">Venceu {fmtD(x.s.prazo)}</Badge> : x.s.cobrar ? <Badge tom="danger">Cobrar ({x.s.diasEnviado} d)</Badge> : x.s.prazo ? fmtD(x.s.prazo) : '—'), esconder: 'md' },
              { k: 'dias', rotulo: 'Parado há', valor: (x) => (['APROVADO', 'PAGO'].includes(x.b.etapa) ? -1 : x.s.diasParado), celula: (x) => (['APROVADO', 'PAGO'].includes(x.b.etapa) ? <span className="text-muted">—</span> : dados && <ChipDias dias={x.s.diasParado} cor={corDias(x.s.diasParado, dados.config)} curto />) },
              { k: 'resp', rotulo: 'Responsável', valor: (x) => x.b.resp, esconder: 'lg' },
              ...(podeValores
                ? [
                    { k: 'orc', rotulo: 'Orçado', tipo: 'brl' as const, valor: (x: L) => x.b.orcado, esconder: 'xl' as const },
                    { k: 'real', rotulo: 'Realizado', tipo: 'brl' as const, valor: (x: L) => x.b.realizado },
                    { k: 'dif', rotulo: 'Diferença', valor: (x: L) => (x.b.orcado != null && x.b.realizado != null ? x.b.realizado - x.b.orcado : null), celula: (x: L) => (x.b.orcado != null && x.b.realizado != null ? <span className={x.b.realizado - x.b.orcado < 0 ? 'text-danger' : ''}>{fmtBRL(x.b.realizado - x.b.orcado)}</span> : <span className="text-muted">—</span>), esconder: 'xl' as const },
                    { k: 'cob', rotulo: 'A cobrar', tipo: 'brl' as const, valor: (x: L) => x.b.aCobrar, esconder: '2xl' as const },
                  ]
                : []),
              { k: 'obs', rotulo: 'Observação', semOrdem: true, celula: (x) => <span className="block max-w-[240px] truncate text-[12px] text-muted" title={x.b.obs}>{x.b.obs || '—'}</span>, esconder: '2xl' },
            ]}
          />
          {!lista.some((x) => x.b.origem === 'planilha') && (
            <p className="mt-3 text-[12.5px] text-muted">
              Os BMs acima vêm das colunas de BM do Controle de Obras ({fmtInt(lista.length)}), sem valores. Os valores, "Pagar Débito" e "Linhas Alteradas" entram com a planilha BMS PENDENTES.
              {comPrazo.length === 0 && ` Para o % no prazo, informe a competência e a data de envio de cada BM (${fmtP(0)} hoje).`}
            </p>
          )}
        </ChartCard>
      </EstadoHab>
      <BMEditor bm={bm} aberto={!!bm} fechar={() => setBm(null)} />
      <ObraDetalhe id={obraAberta} fechar={() => setObraAberta(null)} />
    </>
  );
}
