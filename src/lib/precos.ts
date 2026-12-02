/**
 * Tabela de preços da Comgás.
 *  - base SERVICO: preço por serviço executado (tabela do aditivo; abas "COM SERVIÇO" da planilha) — receita = Σ qtd × preço;
 *  - base NOTA: preço por tipo de nota (alternativa quando a planilha não traz os serviços).
 */
import type { Contrato, Nota, Preco } from './types';

export const chaveTipo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
export const ehServico = (p: Pick<Preco, 'base'>) => p.base === 'SERVICO';

/** "desc×qtd|desc×qtd" → [[desc, qtd]] */
export function lerServicos(s: string | undefined): [string, number][] {
  if (!s) return [];
  return s
    .split('|')
    .map((x) => {
      const i = x.lastIndexOf('×');
      return (i > 0 ? [x.slice(0, i), Number(x.slice(i + 1)) || 0] : [x, 1]) as [string, number];
    })
    .filter(([d, q]) => d && q > 0);
}

function indexar(precos: Preco[]) {
  const por = new Map<string, Preco[]>();
  for (const p of precos) {
    const k = chaveTipo(p.tipo);
    (por.get(k) ?? por.set(k, []).get(k)!).push(p);
  }
  por.forEach((l) => l.sort((a, b) => Number(!!b.contrato) - Number(!!a.contrato) || (b.inicio || '').localeCompare(a.inicio || '')));
  const cache = new Map<string, Preco[] | undefined>();
  return (nome: string, c: Contrato, d: string) => {
    let l = cache.get(nome);
    if (!cache.has(nome)) cache.set(nome, (l = por.get(chaveTipo(nome))));
    if (!l) return NaN;
    for (const p of l) {
      if (p.contrato && p.contrato !== c) continue;
      if (p.inicio && d < p.inicio) continue;
      if (p.fim && d > p.fim) continue;
      return p.valor;
    }
    return NaN;
  };
}

/** Preço por tipo de nota (base NOTA). */
export function criarPrecificador(precos: Preco[]) {
  const f = indexar(precos.filter((p) => !ehServico(p)));
  return (n: Pick<Nota, 't' | 'c' | 'd'>) => f(n.t, n.c, n.d);
}

/** Preço de um serviço executado (base SERVICO). */
export function criarPrecoServico(precos: Preco[]) {
  return indexar(precos.filter(ehServico));
}

/**
 * Valor de cada nota:
 *  - EXEC com serviços: Σ qtd × preço do serviço (serviços sem preço vão em `vf`);
 *  - EXEC sem serviços: preço do tipo de nota;
 *  - NEXEC: média por nota EXEC do mesmo tipo e contrato (estimada, `ve`), senão o preço do tipo de nota.
 */
export function valorarNotas(notas: Nota[], precos: Preco[]) {
  const porTipo = criarPrecificador(precos);
  const porServico = criarPrecoServico(precos);
  const media = new Map<string, { s: number; n: number }>();
  for (const n of notas) {
    n.vf = undefined;
    n.ve = undefined;
    const sv = n.s === 'EXEC' ? lerServicos(n.sv) : [];
    if (sv.length) {
      let v = 0, algum = false;
      for (const [d, q] of sv) {
        const p = porServico(d, n.c, n.d);
        if (isNaN(p)) (n.vf ??= []).push(d);
        else {
          v += q * p;
          algum = true;
        }
      }
      n.v = algum ? v : NaN;
      if (algum && !n.vf) {
        const k = n.t + '|' + n.c;
        const m = media.get(k) ?? { s: 0, n: 0 };
        m.s += v;
        m.n++;
        media.set(k, m);
      }
    } else n.v = n.s === 'EXEC' ? porTipo(n) : NaN;
  }
  for (const n of notas) {
    if (n.s !== 'NEXEC') continue;
    const m = media.get(n.t + '|' + n.c);
    if (m && m.n) {
      n.v = m.s / m.n;
      n.ve = true;
    } else n.v = porTipo(n);
  }
}
