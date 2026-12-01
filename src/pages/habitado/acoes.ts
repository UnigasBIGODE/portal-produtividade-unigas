import { useHab } from '@/context/HabitadoContext';
import { api } from '@/lib/api';
import type { Avanco, BM, EtapaObra, HabConfig, LancLigacao, Obra } from '@/lib/habitado/tipos';

/** Gravações do Habitado: chamam o servidor e atualizam o cache local. */
export function useAcoesHab() {
  const { atualizar, recarregar } = useHab();
  return {
    async salvarObra(id: string, campos: Partial<Obra>) {
      await api('habSalvarObra', { id, campos });
      atualizar((d) => ({ ...d, obras: d.obras.map((o) => (o.id === id ? { ...o, ...campos, ...(campos.status ? { statusOrigem: 'manual' as const } : {}) } : o)) }));
    },
    async salvarEtapa(p: Pick<EtapaObra, 'o' | 'e' | 's' | 'data' | 'resp'>) {
      const e = await api<EtapaObra>('habSalvarEtapa', p);
      atualizar((d) => {
        const existe = d.etapas.some((x) => x.o === e.o && x.e === e.e);
        return { ...d, etapas: existe ? d.etapas.map((x) => (x.o === e.o && x.e === e.e ? e : x)) : [...d.etapas, e] };
      });
      return e;
    },
    async salvarBM(bm: Partial<BM> & { vincular?: boolean }) {
      const b = await api<BM>('habSalvarBM', { bm });
      atualizar((d) => ({ ...d, bms: d.bms.some((x) => x.id === b.id) ? d.bms.map((x) => (x.id === b.id ? b : x)) : [...d.bms, b] }));
      return b;
    },
    async lancarAvanco(p: Pick<Avanco, 'o' | 'grupos' | 'extras' | 'obs'>) {
      const a = await api<Avanco>('habLancarAvanco', p);
      atualizar((d) => ({ ...d, avancos: [a, ...d.avancos] }));
      return a;
    },
    async revisarAvanco(id: string, situacao: 'APROVADO' | 'DEVOLVIDO', revisao: string) {
      const a = await api<Avanco>('habRevisarAvanco', { id, situacao, revisao });
      atualizar((d) => ({ ...d, avancos: d.avancos.map((x) => (x.id === a.id ? a : x)) }));
    },
    async salvarLigacao(p: Pick<LancLigacao, 'o' | 'd' | 'programado' | 'realizado' | 'motivos' | 'obs'>) {
      const l = await api<LancLigacao>('habSalvarLigacao', p);
      atualizar((d) => ({ ...d, ligacoes: d.ligacoes.some((x) => x.id === l.id) ? d.ligacoes.map((x) => (x.id === l.id ? l : x)) : [...d.ligacoes, l] }));
      return l;
    },
    async resolverPendencia(texto: string, resolvida: boolean) {
      await api('habResolverPendencia', { texto, resolvida });
      atualizar((d) => ({ ...d, pendencias: d.pendencias.map((x) => (x.texto === texto ? { ...x, resolvida } : x)) }));
    },
    async salvarConfig(c: HabConfig) {
      const n = await api<HabConfig>('habSalvarConfig', c);
      atualizar((d) => ({ ...d, config: n }));
    },
    recarregar,
  };
}
