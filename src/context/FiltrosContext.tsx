/**
 * Filtros globais (período De/Até, contrato, status, seguimento, município, busca,
 * gasista e tipo clicados nos gráficos) e os dados do período, compartilhados por todas as telas.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { areasDo, useAuth } from './AuthContext';
import { calcular, decodificar, janela, resumir, type Janela, type Recorte, type Resumo } from '@/lib/motor';
import { FILTROS_PADRAO, type Dados, type DadosBrutos, type Filtros } from '@/lib/types';
import { hoje, somarDias, type Granularidade } from '@/lib/datas';

const CHAVE = 'unigasprod_filtros_v1';
const LIMITE_DIAS = 400;

function lerSalvo(): { f: Filtros; gran: Granularidade } {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    if (s) return { f: { ...FILTROS_PADRAO, ...s.f }, gran: s.gran || 'auto' };
  } catch {
    /* ignora */
  }
  return { f: FILTROS_PADRAO, gran: 'auto' };
}

interface Ctx {
  f: Filtros;
  setF: (p: Partial<Filtros>) => void;
  alternar: <K extends keyof Filtros>(k: K, v: Filtros[K]) => void;
  /** Clique numa barra de período: filtra; clicando de novo, volta ao período anterior. */
  detalharPeriodo: (de: string, ate: string, c?: Filtros['c']) => void;
  limpar: () => void;
  gran: Granularidade;
  setGran: (g: Granularidade) => void;
  w: Janela;
  /** O período escolhido passou do limite e foi encurtado. */
  encurtado: boolean;
  dados: Dados | undefined;
  carregando: boolean;
  erro: unknown;
  recarregar: () => void;
  recorte: Recorte | null;
  resumo: Resumo | null;
  /** Resumo do período anterior de mesmo tamanho (para as variações). */
  anterior: { resumo: Resumo; w: Janela } | null;
}

const C = createContext<Ctx | null>(null);

export function FiltrosProvider({ children }: { children: ReactNode }) {
  const { config, setConfig, usuario } = useAuth();
  const inicial = useRef(lerSalvo());
  const [f, setFEstado] = useState<Filtros>(inicial.current.f);
  const [gran, setGran] = useState<Granularidade>(inicial.current.gran);
  const [voltar, setVoltar] = useState<Pick<Filtros, 'de' | 'ate' | 'c'> | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify({ f, gran }));
    } catch {
      /* ignora */
    }
  }, [f, gran]);

  // contrato fora da permissão do usuário
  useEffect(() => {
    if (usuario && f.c !== 'all' && !usuario.contratos.includes(f.c)) setFEstado((x) => ({ ...x, c: 'all' }));
  }, [usuario, f.c]);

  const setF = useCallback((p: Partial<Filtros>) => {
    setFEstado((x) => {
      const n = { ...x, ...p };
      if (n.de && n.ate && n.de > n.ate) [n.de, n.ate] = [n.ate, n.de];
      return n;
    });
    if ('de' in p || 'ate' in p) setVoltar(null);
  }, []);
  const alternar = useCallback(<K extends keyof Filtros>(k: K, v: Filtros[K]) => setFEstado((x) => ({ ...x, [k]: x[k] === v ? FILTROS_PADRAO[k] : v })), []);
  const detalharPeriodo = useCallback(
    (de: string, ate: string, c?: Filtros['c']) => {
      if (f.de === de && f.ate === ate && (c === undefined || f.c === c)) {
        const v = voltar ?? { de: '', ate: '', c: 'all' as const };
        setVoltar(null);
        setFEstado((x) => ({ ...x, ...v }));
      } else {
        if (!voltar) setVoltar({ de: f.de, ate: f.ate, c: f.c });
        setFEstado((x) => ({ ...x, de, ate, ...(c ? { c } : {}) }));
      }
    },
    [f.de, f.ate, f.c, voltar],
  );
  const limpar = useCallback(() => setFEstado((x) => ({ ...FILTROS_PADRAO, de: x.de, ate: x.ate })), []);

  // período efetivo
  const { w, encurtado } = useMemo(() => {
    const t = hoje();
    const ate = f.ate || config?.dataMax || t;
    let de = f.de || config?.dataMin || ate;
    let enc = false;
    const j0 = janela(de, ate);
    if (j0.dias > LIMITE_DIAS) {
      de = somarDias(j0.ate, -(LIMITE_DIAS - 1));
      enc = true;
    }
    return { w: janela(de < j0.de ? j0.de : de, j0.ate), encurtado: enc };
  }, [f.de, f.ate, config?.dataMin, config?.dataMax]);

  // busca o período e, se couber, também o período anterior (para as comparações)
  const comAnterior = w.dias <= LIMITE_DIAS / 2;
  const busca = { de: comAnterior ? somarDias(w.de, -w.dias) : w.de, ate: w.ate };
  const q = useQuery({
    queryKey: ['dados', busca.de, busca.ate, config?.versaoDados, usuario?.id],
    queryFn: async () => {
      const b = await api<DadosBrutos>('dados', busca);
      if (b.config && config && b.config.versaoDados !== config.versaoDados) setConfig(b.config);
      return decodificar(b);
    },
    enabled: !!usuario && areasDo(usuario).includes('PRODUTIVIDADE'),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
  });
  const dados = q.data;

  const recorte = useMemo(() => (dados ? calcular(dados, f, w) : null), [dados, f, w]);
  const resumo = useMemo(() => (recorte ? resumir(recorte) : null), [recorte]);
  const anterior = useMemo(() => {
    if (!dados || !comAnterior || dados.de > somarDias(w.de, -w.dias)) return null;
    const wp = janela(somarDias(w.de, -w.dias), somarDias(w.de, -1));
    const r = resumir(calcular(dados, f, wp));
    return r.nsT || r.tot ? { resumo: r, w: wp } : null;
  }, [dados, f, w, comAnterior]);

  const valor: Ctx = {
    f,
    setF,
    alternar,
    detalharPeriodo,
    limpar,
    gran,
    setGran,
    w,
    encurtado,
    dados,
    carregando: q.isLoading,
    erro: q.error,
    recarregar: () => void q.refetch(),
    recorte,
    resumo,
    anterior,
  };
  return <C.Provider value={valor}>{children}</C.Provider>;
}

export function useFiltros() {
  const c = useContext(C);
  if (!c) throw new Error('useFiltros fora do FiltrosProvider');
  return c;
}
