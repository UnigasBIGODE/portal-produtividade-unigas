import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { mensagemErro } from '@/lib/api';
import type { Pendencia } from '@/lib/habitado/tipos';
import { ChartCard } from '@/components/ChartCard';
import { Badge, Card, EmptyState, PageHeader, Pills } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacao, BotoesExportar, EstadoHab } from './comum';
import { ObraDetalhe } from './ObraDetalhe';
import { useAcoesHab } from './acoes';

const ROT: Record<Pendencia['tipo'], string> = {
  CODIGO: 'Código diário desconhecido',
  SEM_NC: 'Sem Nota de Controle',
  ENCARREGADO: 'Encarregado divergente',
  CABECALHO: 'Cabeçalho do cronograma',
  META: 'Meta BP',
  REGIAO: 'Região',
  CONTROLE: 'Controle de Obras',
  DUPLICADA: 'Obra repetida',
  CAMPO: 'Campo fora do padrão',
};

export default function PendenciasHab() {
  useTitulo('A confirmar · Habitado');
  const { dados, pode } = useHab();
  const acoes = useAcoesHab();
  const toast = useToast();
  const [ver, setVer] = useState<'abertas' | 'todas'>('abertas');
  const [obra, setObra] = useState<string | null>(null);
  const lista = (dados?.pendencias ?? []).filter((p) => ver === 'todas' || !p.resolvida);
  const tipos = [...new Set(lista.map((p) => p.tipo))];
  const alternar = async (p: Pendencia) => {
    try {
      await acoes.resolverPendencia(p.texto, !p.resolvida);
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    }
  };
  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Administração"
        title="A confirmar"
        subtitle="O que a importação não conseguiu interpretar. Nada foi inventado: os campos ficaram vazios e editáveis."
        actions={<BotoesExportar nome="habitado-a-confirmar" abas={() => [{ nome: 'A confirmar', linhas: lista.map((p) => ({ Tipo: ROT[p.tipo], Fonte: p.fonte, Descrição: p.texto, Detalhe: p.detalhe ?? '', Resolvida: p.resolvida ? 'sim' : '' })) }]} />}
      />
      <EstadoHab>
        <Pills value={ver} onChange={setVer} itens={[{ value: 'abertas', label: 'Em aberto', count: (dados?.pendencias ?? []).filter((p) => !p.resolvida).length }, { value: 'todas', label: 'Todas', count: dados?.pendencias.length }]} className="mb-4" />
        {!lista.length ? (
          <Card><EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title="Nada a confirmar" /></Card>
        ) : (
          <div className="space-y-6">
            {tipos.map((t) => (
              <ChartCard key={t} title={`${ROT[t]} (${lista.filter((p) => p.tipo === t).length})`}>
                <ul className="divide-y divide-line">
                  {lista.filter((p) => p.tipo === t).map((p) => (
                    <li key={p.texto} className="flex items-start gap-3 py-2.5">
                      <input type="checkbox" className="mt-1 h-4 w-4 accent-[#E30613]" checked={!!p.resolvida} disabled={!pode('revisar')} onChange={() => alternar(p)} aria-label="Resolvida" />
                      <div className={`min-w-0 flex-1 text-[13.5px] ${p.resolvida ? 'text-muted line-through' : ''}`}>
                        {p.texto}
                        {p.detalhe && <span className="block text-[12px] text-muted">{p.detalhe}</span>}
                      </div>
                      {p.fonte && <Badge className="shrink-0">{p.fonte}</Badge>}
                      {p.o && dados?.obras.some((o) => o.id === p.o) && (
                        <button className="shrink-0 text-[12.5px] font-semibold text-brand hover:underline" onClick={() => setObra(p.o!)}>Abrir obra</button>
                      )}
                    </li>
                  ))}
                </ul>
              </ChartCard>
            ))}
          </div>
        )}
      </EstadoHab>
      <ObraDetalhe id={obra} fechar={() => setObra(null)} />
    </>
  );
}
