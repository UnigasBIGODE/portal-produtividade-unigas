import { useMemo, useState } from 'react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { nomeObra, precisamAtencao } from '@/lib/habitado/calculos';
import { ChartCard } from '@/components/ChartCard';
import { PageHeader, Pills } from '@/components/ui';
import { AvisoSimulacao, BotoesExportar, EstadoHab, FiltrosHabitado, VerComo } from './comum';
import { ListaAtencao } from './Dashboard';
import { ObraDetalhe } from './ObraDetalhe';

export default function AlertasHab() {
  useTitulo('Alertas · Habitado');
  const { dados, ix, obras, hoje } = useHab();
  const [tipo, setTipo] = useState('todos');
  const [aberta, setAberta] = useState<string | null>(null);
  const itens = useMemo(() => {
    if (!dados || !ix) return [];
    const ids = new Set(obras.map((o) => o.id));
    return precisamAtencao(obras, dados.bms.filter((b) => ids.has(b.o)), ix, dados.config, hoje, new Date());
  }, [dados, ix, obras, hoje]);
  const conta = (t: string) => itens.filter((i) => i.tipo === t).length;
  const vis = itens.filter((i) => tipo === 'todos' || (tipo === 'BM' ? i.tipo === 'BM' || i.tipo === 'COBRANCA' : i.tipo === tipo));
  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Prédios"
        title="Alertas"
        subtitle="Tudo que está parado além do limite, do mais antigo para o mais novo."
        actions={
          <>
            <VerComo />
            <BotoesExportar nome="habitado-alertas" abas={() => [{ nome: 'Alertas', linhas: vis.map((a) => ({ Obra: nomeObra(ix?.obra.get(a.o)), Tipo: a.tipo, Item: a.titulo, Detalhe: a.detalhe, Dias: a.dias, Cor: a.cor, Responsável: a.resp })) }]} />
          </>
        }
      />
      <EstadoHab>
        <div className="no-print mb-6 flex flex-wrap items-center gap-3">
          <FiltrosHabitado semMes />
        </div>
        <ChartCard
          title={`${vis.length} alertas`}
          acao={
            <Pills
              value={tipo}
              onChange={setTipo}
              itens={[
                { value: 'todos', label: 'Todos', count: itens.length },
                { value: 'BM', label: 'BMs', count: conta('BM') + conta('COBRANCA') },
                { value: 'ETAPA', label: 'Etapas', count: conta('ETAPA') },
                { value: 'LANCAMENTO', label: 'Lançamentos', count: conta('LANCAMENTO') },
              ]}
            />
          }
        >
          <ListaAtencao itens={vis} abrir={setAberta} />
        </ChartCard>
      </EstadoHab>
      <ObraDetalhe id={aberta} fechar={() => setAberta(null)} />
    </>
  );
}
