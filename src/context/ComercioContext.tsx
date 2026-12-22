import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { api } from '@/lib/api';
import { hoje as hojeIso } from '@/lib/datas';
import type { PerfilHab } from '@/lib/types';
import type { CodigoCom, ComDados, PortalCom, RegEtapaCom } from '@/lib/comercio/tipos';
import { calcularTudo, nomeSemDocumento, type ObraCalc } from '@/lib/comercio/calculos';
import { useAuth } from './AuthContext';

type VerComo = { perfil: PerfilHab; sigla: string };
interface Ctx {
  bruto: ComDados | undefined;
  /** Dados como o perfil (ou o "ver como") enxerga. */
  dados: ComDados | undefined;
  obras: ObraCalc[];
  perfil: PerfilHab | null;
  simulando: boolean;
  podeSimular: boolean;
  verComo: VerComo | null;
  setVerComo: (v: VerComo | null) => void;
  hoje: string;
  carregando: boolean;
  erro: unknown;
  recarregar: () => void;
  pode: (acao: 'importar' | 'editar' | 'revisar' | 'valores' | 'telefone' | 'documentos') => boolean;
  definir: (d: ComDados) => void;
  salvarObra: (id: string, campos: Partial<PortalCom>) => Promise<void>;
  salvarEtapa: (p: Pick<RegEtapaCom, 'o' | 'e' | 's' | 'data' | 'resp'>) => Promise<void>;
  salvarCodigos: (c: CodigoCom[]) => Promise<void>;
  resolverPendencia: (texto: string, resolvida: boolean) => Promise<void>;
}
const C = createContext<Ctx | null>(null);

/** Mesmas regras de podeCom_ (apps-script/10_api.gs). O servidor é quem manda; aqui é só para a tela. */
const REGRAS: Record<Parameters<Ctx['pode']>[0], PerfilHab[]> = {
  importar: ['ADMIN'],
  editar: ['ADMIN', 'SUPERVISOR', 'ADMINISTRATIVO'],
  revisar: ['ADMIN', 'SUPERVISOR'],
  valores: ['ADMIN', 'COORDENACAO', 'SUPERVISOR'],
  telefone: ['ADMIN', 'COORDENACAO', 'ADMINISTRATIVO', 'SUPERVISOR'],
  documentos: ['ADMIN', 'COORDENACAO', 'ADMINISTRATIVO'],
};

function recortar(d: ComDados, perfil: PerfilHab, sigla: string): ComDados {
  let x = d;
  if (perfil === 'ENCARREGADO') {
    const m = new Set(d.portal.filter((p) => sigla && p.equipe.toUpperCase() === sigla).map((p) => p.o));
    const so = <T extends { o: string }>(l: T[]) => l.filter((y) => m.has(y.o));
    x = { ...d, obras: d.obras.filter((o) => m.has(o.id)), portal: so(d.portal), etapas: so(d.etapas), historico: so(d.historico) };
  }
  if (!REGRAS.revisar.includes(perfil)) x = { ...x, pendencias: [] };
  if (!REGRAS.documentos.includes(perfil)) x = { ...x, semDocumentos: true, obras: x.obras.map((o) => ({ ...o, cnpj: '', rvp: '', cliente: nomeSemDocumento(o.cliente) })) };
  if (!REGRAS.telefone.includes(perfil)) x = { ...x, semTelefone: true, obras: x.obras.map((o) => ({ ...o, celular: '', telefone: '' })) };
  if (!REGRAS.valores.includes(perfil)) x = { ...x, semValores: true, portal: x.portal.map((p) => ({ ...p, valor: null })) };
  return x;
}

export function ComercioProvider({ children }: { children: ReactNode }) {
  const { usuario, perfilCom } = useAuth();
  const qc = useQueryClient();
  const naArea = useLocation().pathname.startsWith('/comercio');
  const chave = useMemo(() => ['com', usuario?.id], [usuario?.id]);
  const q = useQuery({ queryKey: chave, queryFn: () => api<ComDados>('comDados'), enabled: !!usuario && !!perfilCom && naArea, staleTime: 60_000 });
  const [verComo, setVerComo] = useState<VerComo | null>(null);
  const podeSimular = perfilCom === 'ADMIN' || perfilCom === 'COORDENACAO';
  const efetivo = podeSimular ? verComo : null;
  const perfil = efetivo?.perfil ?? perfilCom;
  const hoje = hojeIso();
  const dados = useMemo(() => (q.data && efetivo ? recortar(q.data, efetivo.perfil, efetivo.sigla) : q.data), [q.data, efetivo]);
  const obras = useMemo(() => (dados ? calcularTudo(dados, hoje) : []), [dados, hoje]);
  const mudar = useCallback((fn: (d: ComDados) => ComDados) => qc.setQueryData<ComDados>(chave, (d) => (d ? fn(d) : d)), [qc, chave]);

  const value: Ctx = {
    bruto: q.data,
    dados,
    obras,
    perfil,
    simulando: !!efetivo,
    podeSimular,
    verComo: efetivo,
    setVerComo,
    hoje,
    carregando: q.isLoading,
    erro: q.error,
    recarregar: () => q.refetch(),
    pode: (a) => !!perfil && REGRAS[a].includes(perfil),
    definir: (d) => qc.setQueryData(chave, d),
    async salvarObra(id, campos) {
      const r = await api<PortalCom>('comSalvarObra', { id, campos });
      mudar((d) => ({ ...d, portal: [...d.portal.filter((x) => x.o !== id), r] }));
    },
    async salvarEtapa(p) {
      const e = await api<RegEtapaCom>('comSalvarEtapa', p);
      mudar((d) => ({ ...d, etapas: [...d.etapas.filter((x) => !(x.o === e.o && x.e === e.e)), e] }));
    },
    async salvarCodigos(codigos) {
      const r = await api<CodigoCom[]>('comSalvarCodigos', { codigos });
      mudar((d) => ({ ...d, codigos: r }));
    },
    async resolverPendencia(texto, resolvida) {
      await api('comResolverPendencia', { texto, resolvida });
      mudar((d) => ({ ...d, pendencias: d.pendencias.map((x) => (x.texto === texto ? { ...x, resolvida } : x)) }));
    },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useCom() {
  const c = useContext(C);
  if (!c) throw new Error('useCom fora do ComercioProvider');
  return c;
}
