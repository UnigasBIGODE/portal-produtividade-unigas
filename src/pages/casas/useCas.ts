import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import type { CasDados, PortalCas } from '@/lib/casas/tipos';
import { calcular } from '@/lib/casas/calculos';

export function useCas() {
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const chave = ['cas', usuario?.id];
  const q = useQuery({ queryKey: chave, queryFn: () => api<CasDados>('casDados'), enabled: !!usuario, staleTime: 60_000 });
  const calc = useMemo(() => (q.data ? calcular(q.data) : null), [q.data]);
  return {
    dados: q.data,
    calc,
    carregando: q.isLoading,
    erro: q.error,
    recarregar: () => q.refetch(),
    definir: (d: CasDados) => qc.setQueryData(chave, d),
    async salvar(chaves: string[], campos: { lecom?: string; verificado?: boolean; obs?: string }) {
      const portal = await api<PortalCas[]>('casSalvar', { chaves, campos });
      qc.setQueryData<CasDados>(chave, (d) => (d ? { ...d, portal } : d));
    },
    async resolver(texto: string, resolvida: boolean) {
      await api('casResolver', { texto, resolvida });
      qc.setQueryData<CasDados>(chave, (d) => (d ? { ...d, pendencias: d.pendencias.map((p) => (p.texto === texto ? { ...p, resolvida } : p)) } : d));
    },
  };
}
