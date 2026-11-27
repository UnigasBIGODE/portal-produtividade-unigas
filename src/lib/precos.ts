/** Tabela de preços da Comgás: valor unitário de cada nota pelo tipo de serviço. */
import type { Nota, Preco } from './types';

export const chaveTipo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

/**
 * Para cada nota, o preço mais específico que vale na data dela:
 * contrato da nota antes de "ambos os contratos", e a vigência mais recente.
 */
export function criarPrecificador(precos: Preco[]) {
  const porTipo = new Map<string, Preco[]>();
  for (const p of precos) {
    const k = chaveTipo(p.tipo);
    (porTipo.get(k) ?? porTipo.set(k, []).get(k)!).push(p);
  }
  porTipo.forEach((l) => l.sort((a, b) => Number(!!b.contrato) - Number(!!a.contrato) || (b.inicio || '').localeCompare(a.inicio || '')));
  const cache = new Map<string, Preco[] | undefined>();
  return (n: Pick<Nota, 't' | 'c' | 'd'>) => {
    let l = cache.get(n.t);
    if (!cache.has(n.t)) cache.set(n.t, (l = porTipo.get(chaveTipo(n.t))));
    if (!l) return NaN;
    for (const p of l) {
      if (p.contrato && p.contrato !== n.c) continue;
      if (p.inicio && n.d < p.inicio) continue;
      if (p.fim && n.d > p.fim) continue;
      return p.valor;
    }
    return NaN;
  };
}
