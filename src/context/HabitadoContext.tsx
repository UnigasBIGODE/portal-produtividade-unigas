import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { api } from '@/lib/api';
import { hoje as hojeIso } from '@/lib/datas';
import type { PerfilHab } from '@/lib/types';
import type { HabDados, Obra, Regiao, StatusObra } from '@/lib/habitado/tipos';
import { indexar, type Indices } from '@/lib/habitado/calculos';
import { useAuth } from './AuthContext';

export interface FiltrosHab {
  mes: string; // AAAA-MM
  regiao: '' | Regiao;
  enc: string;
  tipologia: string;
  status: '' | StatusObra;
}

interface Ctx {
  bruto: HabDados | undefined;
  /** Dados como o perfil (ou o "ver como") enxerga. */
  dados: HabDados | undefined;
  ix: Indices | undefined;
  /** Obras depois dos filtros da tela. */
  obras: Obra[];
  perfil: PerfilHab | null;
  sigla: string;
  podeValores: boolean;
  simulando: boolean;
  podeSimular: boolean;
  verComo: { perfil: PerfilHab; sigla: string } | null;
  setVerComo: (v: { perfil: PerfilHab; sigla: string } | null) => void;
  f: FiltrosHab;
  setF: (p: Partial<FiltrosHab>) => void;
  limpar: () => void;
  hoje: string;
  carregando: boolean;
  erro: unknown;
  recarregar: () => void;
  /** Substitui o cache após uma gravação. */
  atualizar: (fn: (d: HabDados) => HabDados) => void;
  pode: (acao: 'editarObra' | 'etapa' | 'bm' | 'avanco' | 'revisar' | 'ligacao' | 'importar') => boolean;
}

const C = createContext<Ctx | null>(null);
const VALORES: PerfilHab[] = ['ADMIN', 'COORDENACAO', 'SUPERVISOR'];
const FILTROS0: FiltrosHab = { mes: hojeIso().slice(0, 7), regiao: '', enc: '', tipologia: '', status: '' };

/** Aplica no navegador as mesmas regras do servidor (para o "ver como"). */
function recortar(d: HabDados, perfil: PerfilHab | null, sigla: string): HabDados {
  let x = d;
  if (perfil === 'ENCARREGADO') {
    const minhas = new Set(d.obras.filter((o) => sigla && o.enc === sigla).map((o) => o.id));
    const so = <T extends { o: string }>(l: T[]) => l.filter((y) => minhas.has(y.o));
    x = { ...d, obras: d.obras.filter((o) => minhas.has(o.id)), dias: so(d.dias), etapas: so(d.etapas), avancos: so(d.avancos), ligacoes: so(d.ligacoes), metas: [], bms: [], pendencias: [] };
  } else if (perfil === 'LIGACAO') x = { ...d, bms: [], pendencias: [] };
  else if (perfil === 'INSTALADOR') x = { ...d, obras: d.obras.filter((o) => o.status !== 'ENCERRADA'), dias: [], etapas: [], bms: [], avancos: [], ligacoes: [], metas: [], pendencias: [] };
  if (!perfil || !VALORES.includes(perfil))
    x = { ...x, semValores: true, bms: x.bms.map((b) => ({ ...b, orcado: null, realizado: null, pendente: null, saldo: null, valorAtualizado: null, valorPago: null, aCobrar: null, compensaValor: null })) };
  return x;
}

export function HabitadoProvider({ children }: { children: ReactNode }) {
  const { usuario, perfilHab } = useAuth();
  const qc = useQueryClient();
  const naArea = useLocation().pathname.startsWith('/habitado');
  const q = useQuery({ queryKey: ['hab', usuario?.id], queryFn: () => api<HabDados>('habDados'), enabled: !!usuario && !!perfilHab && naArea, staleTime: 60_000 });
  const [verComo, setVerComoEstado] = useState<{ perfil: PerfilHab; sigla: string } | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem('hab_ver_como') || 'null');
    } catch {
      return null;
    }
  });
  const setVerComo = useCallback((v: { perfil: PerfilHab; sigla: string } | null) => {
    setVerComoEstado(v);
    try {
      sessionStorage.setItem('hab_ver_como', JSON.stringify(v));
    } catch {
      /* ignora */
    }
  }, []);
  const [f, setFEstado] = useState<FiltrosHab>(() => {
    try {
      return { ...FILTROS0, ...JSON.parse(localStorage.getItem('hab_filtros') || '{}') };
    } catch {
      return FILTROS0;
    }
  });
  const setF = useCallback((p: Partial<FiltrosHab>) => {
    setFEstado((a) => {
      const n = { ...a, ...p };
      try {
        localStorage.setItem('hab_filtros', JSON.stringify(n));
      } catch {
        /* ignora */
      }
      return n;
    });
  }, []);

  const podeSimular = perfilHab === 'ADMIN' || perfilHab === 'COORDENACAO';
  const efetivo = podeSimular && verComo ? verComo : null;
  const perfil = efetivo?.perfil ?? perfilHab ?? null;
  const sigla = efetivo ? efetivo.sigla : (usuario?.encarregado ?? '');
  const dados = useMemo(() => (q.data ? (efetivo ? recortar(q.data, perfil, sigla) : q.data) : undefined), [q.data, efetivo, perfil, sigla]);
  const ix = useMemo(() => (dados ? indexar(dados) : undefined), [dados]);
  const obras = useMemo(
    () => (dados?.obras ?? []).filter((o) => (!f.regiao || o.regiao === f.regiao) && (!f.enc || o.enc === f.enc) && (!f.tipologia || o.tipologia === f.tipologia) && (!f.status || o.status === f.status)),
    [dados, f],
  );

  const value: Ctx = {
    bruto: q.data,
    dados,
    ix,
    obras,
    perfil,
    sigla,
    podeValores: !!perfil && VALORES.includes(perfil) && !dados?.semValores,
    simulando: !!efetivo,
    podeSimular,
    verComo: podeSimular ? verComo : null,
    setVerComo,
    f,
    setF,
    limpar: () => setF({ regiao: '', enc: '', tipologia: '', status: '' }),
    hoje: hojeIso(),
    carregando: q.isLoading,
    erro: q.error,
    recarregar: () => q.refetch(),
    atualizar: (fn) => qc.setQueryData<HabDados>(['hab', usuario?.id], (d) => (d ? fn(d) : d)),
    pode: (acao) => {
      // no "ver como", as ações seguem o perfil simulado (e o servidor confere o perfil real)
      const p = perfil;
      if (!p) return false;
      switch (acao) {
        case 'importar':
          return p === 'ADMIN';
        case 'editarObra':
        case 'bm':
        case 'revisar':
          return p === 'ADMIN' || p === 'SUPERVISOR';
        case 'etapa':
          return p === 'ADMIN' || p === 'SUPERVISOR' || p === 'ADMINISTRATIVO';
        case 'avanco':
          return p === 'ADMIN' || p === 'SUPERVISOR' || p === 'ENCARREGADO' || p === 'LIGACAO';
        case 'ligacao':
          return p === 'ADMIN' || p === 'SUPERVISOR' || p === 'LIGACAO';
      }
    },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useHab() {
  const c = useContext(C);
  if (!c) throw new Error('useHab fora do HabitadoProvider');
  return c;
}
