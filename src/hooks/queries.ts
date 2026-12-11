import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Anexo, Custo, Gasista, MunicipioManual, Preco } from '@/lib/types';
import { areasDo, useAuth } from '@/context/AuthContext';

export function useDebounce<T>(valor: T, ms = 400) {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

export function useTitulo(titulo: string) {
  useEffect(() => {
    document.title = `${titulo} · Produtividade Unigás`;
  }, [titulo]);
}

/** Anima um número do valor anterior (ou 0) até o novo valor, com easing suave. */
export function useCountUp(alvo: number | null | undefined, duracao = 1100) {
  const [v, setV] = useState(0);
  const atual = useRef(0);
  useEffect(() => {
    if (alvo === null || alvo === undefined || isNaN(alvo)) return;
    const reduz = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduz) {
      atual.current = alvo;
      setV(alvo);
      return;
    }
    let raf = 0;
    const inicio = performance.now();
    const de = atual.current;
    const passo = (t: number) => {
      const p = Math.min(1, (t - inicio) / duracao);
      const e = 1 - Math.pow(1 - p, 4);
      const x = de + (alvo - de) * e;
      atual.current = x;
      setV(x);
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [alvo, duracao]);
  return v;
}

export function useGasistas() {
  const { usuario } = useAuth();
  return useQuery({ queryKey: ['gasistas', usuario?.id], queryFn: () => api<Gasista[]>('gasistas'), staleTime: 10 * 60_000, enabled: !!usuario && areasDo(usuario).includes('PRODUTIVIDADE') });
}

export function useAnexos(gasista: string | null) {
  return useQuery({ queryKey: ['anexos', gasista], queryFn: () => api<Anexo[]>('anexos', { gasista }), enabled: !!gasista, staleTime: 5 * 60_000 });
}

export function useMunicipiosManuais() {
  const { usuario } = useAuth();
  return useQuery({ queryKey: ['municipios', usuario?.id], queryFn: () => api<MunicipioManual[]>('municipios'), staleTime: 30 * 60_000, enabled: !!usuario && areasDo(usuario).includes('PRODUTIVIDADE') });
}

export function useCustos() {
  const { usuario } = useAuth();
  return useQuery({ queryKey: ['custos', usuario?.id], queryFn: () => api<Custo[]>('custos'), staleTime: 60_000, enabled: !!usuario && areasDo(usuario).includes('PRODUTIVIDADE') });
}

export function usePrecos() {
  const { usuario } = useAuth();
  return useQuery({ queryKey: ['precos', usuario?.id], queryFn: () => api<Preco[]>('precos'), staleTime: 60_000, enabled: !!usuario && areasDo(usuario).includes('PRODUTIVIDADE') });
}

export function usePlacas() {
  const { usuario } = useAuth();
  return useQuery({ queryKey: ['placas', usuario?.id], queryFn: () => api<import('@/lib/types').Placa[]>('placas'), staleTime: 60_000, enabled: !!usuario && areasDo(usuario).includes('PRODUTIVIDADE') });
}
