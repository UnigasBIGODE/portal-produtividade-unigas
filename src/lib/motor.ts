/**
 * Motor de cálculo do painel: filtra as notas, rateia os custos pelos dias do período
 * e pelos filtros, e monta os agrupamentos usados nos cartões, gráficos e tabelas.
 */
import type { Custo, Dados, Filtros, Nota, Preco } from './types';
import { diasEntre, sobreposicao } from './datas';
import { valorarNotas } from './precos';

export interface Janela {
  de: string;
  ate: string;
  dias: number;
}

export interface CustoRateado {
  c: string;
  g: string;
  sal: number;
  comb: number;
  ped: number;
  out: number;
  tot: number;
  meta: number;
}

export interface Recorte {
  ns: Nota[]; // notas sem o filtro de status
  nf: Nota[]; // notas com todos os filtros
  custos: CustoRateado[];
  f: Filtros;
  w: Janela;
}

export type Ignorar = Partial<Record<'c' | 'sg' | 'ci' | 'g' | 't', boolean>>;

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const inc = <K>(m: Map<K, number>, k: K, v = 1) => m.set(k, (m.get(k) || 0) + v);
export const maior = <K>(m: Map<K, number>): [K, number] | null => {
  let bk: K | null = null, bv = -1;
  for (const [k, v] of m) if (v > bv) { bk = k; bv = v; }
  return bk === null ? null : [bk, bv];
};
export const ordenarMapa = <K>(m: Map<K, number>) => [...m].sort((a, b) => b[1] - a[1]);

export function janela(de: string, ate: string): Janela {
  if (de > ate) [de, ate] = [ate, de];
  return { de, ate, dias: diasEntre(de, ate) + 1 };
}

function passa(n: Nota, f: Filtros, ign: Ignorar, qn: string) {
  if (!ign.sg && f.sg !== 'all' && n.sg !== f.sg) return false;
  if (!ign.ci && f.ci !== 'all' && n.ci !== f.ci) return false;
  if (!ign.g && f.g && n.g !== f.g) return false;
  if (!ign.t && f.t && n.t !== f.t) return false;
  if (qn) {
    if (n._q === undefined) n._q = norm([n.g, n.t, n.ci, n.m, n.sg, n.n].join(' '));
    if (!n._q.includes(qn)) return false;
  }
  return true;
}

export function calcular(dados: Dados, f: Filtros, w: Janela, ign: Ignorar = {}): Recorte {
  const qn = norm(f.q), ns: Nota[] = [], base = new Map<string, number>();
  for (const n of dados.notas) {
    if (n.d < w.de || n.d > w.ate) continue;
    if (!ign.c && f.c !== 'all' && n.c !== f.c) continue;
    inc(base, n.c + '|' + n.g);
    if (passa(n, f, ign, qn)) ns.push(n);
  }
  const nf = f.s === 'all' ? ns : ns.filter((n) => n.s === f.s);
  const porNota = (!ign.sg && f.sg !== 'all') || (!ign.ci && f.ci !== 'all') || !!qn || (!ign.t && !!f.t);
  let fc: Map<string, number> | null = null;
  if (porNota) {
    fc = new Map();
    for (const n of ns) inc(fc, n.c + '|' + n.g);
  }
  const custos: CustoRateado[] = [];
  for (const r of dados.custos) {
    if (!ign.c && f.c !== 'all' && r.contrato !== f.c) continue;
    if (!ign.g && f.g && r.gasista !== f.g) continue;
    const ov = sobreposicao(r.inicio, r.fim, w.de, w.ate);
    if (!ov) continue;
    const dias = ov / (diasEntre(r.inicio, r.fim) + 1), k = r.contrato + '|' + r.gasista;
    let fat = 1;
    if (fc) {
      const b = base.get(k) || 0;
      fat = b ? (fc.get(k) || 0) / b : 0;
      if (!b && qn && f.sg === 'all' && f.ci === 'all' && !f.t && norm(r.gasista).includes(qn)) fat = 1;
    }
    const x = dias * fat;
    if (!x) continue;
    const sal = r.salario * x, comb = r.combustivel * x, ped = r.pedagio * x, out = r.outras * x;
    custos.push({ c: r.contrato, g: r.gasista, sal, comb, ped, out, tot: sal + comb + ped + out, meta: (r.meta || 0) * x });
  }
  return { ns, nf, custos, f, w };
}

function execPorChave(ns: Nota[]) {
  const m = new Map<string, number>();
  for (const n of ns) if (n.s === 'EXEC') inc(m, n.c + '|' + n.g);
  return m;
}

export interface Resumo {
  total: number;
  exec: number;
  nexec: number;
  interior: number;
  vale: number;
  nsT: number;
  nsE: number;
  nsN: number;
  sal: number;
  comb: number;
  ped: number;
  out: number;
  tot: number;
  meta: number;
  metaExec: number;
  gasistas: number;
  taxaExec: number;
  taxaNexec: number;
  custoPorExec: number;
  custoNexec: number;
  custoMedio: number;
  atingimento: number;
  segOfensor: [string, number] | null;
  motivoOfensor: [string, number] | null;
  /** Receita das notas EXEC pela tabela de preços da Comgás. */
  receita: number;
  /** Receita que as notas NEXEC teriam gerado. */
  receitaPerdida: number;
  /** Receita − custo operacional. */
  margem: number;
  margemPct: number;
  /** Notas sem preço cadastrado para o tipo de serviço. */
  semPreco: number;
  tiposSemPreco: Map<string, number>;
}

export function resumir(r: Recorte): Resumo {
  const k = { total: r.nf.length, exec: 0, nexec: 0, interior: 0, vale: 0, nsT: r.ns.length, nsE: 0, nsN: 0, sal: 0, comb: 0, ped: 0, out: 0, tot: 0, meta: 0, metaExec: 0, gasistas: 0 };
  const seg = new Map<string, number>(), mot = new Map<string, number>();
  for (const n of r.nf) {
    if (n.s === 'EXEC') k.exec++;
    else {
      k.nexec++;
      inc(seg, n.sg);
      inc(mot, n.m || 'Sem motivo informado');
    }
    if (n.c === 'VALE') k.vale++;
    else k.interior++;
  }
  let receita = 0, receitaPerdida = 0, semPreco = 0;
  const tiposSemPreco = new Map<string, number>();
  for (const n of r.ns) {
    n.s === 'EXEC' ? k.nsE++ : k.nsN++;
    if (isNaN(n.v) || n.vf?.length) {
      semPreco++;
      (n.vf?.length ? n.vf : [n.t]).forEach((t) => inc(tiposSemPreco, t));
    }
    if (isNaN(n.v)) continue;
    if (n.s === 'EXEC') receita += n.v;
    else receitaPerdida += n.v;
  }
  const eb = execPorChave(r.ns), gs = new Set<string>(), mk = new Set<string>();
  for (const c of r.custos) {
    k.sal += c.sal; k.comb += c.comb; k.ped += c.ped; k.out += c.out; k.tot += c.tot;
    if (c.tot > 0) gs.add(c.g);
    if (c.meta > 0) { k.meta += c.meta; mk.add(c.c + '|' + c.g); }
  }
  for (const x of mk) k.metaExec += eb.get(x) || 0;
  k.gasistas = gs.size;
  return {
    ...k,
    taxaExec: k.nsT ? (k.nsE / k.nsT) * 100 : NaN,
    taxaNexec: k.nsT ? (k.nsN / k.nsT) * 100 : NaN,
    custoPorExec: k.nsE ? k.tot / k.nsE : NaN,
    custoNexec: k.nsT ? (k.tot * k.nsN) / k.nsT : NaN,
    custoMedio: k.gasistas ? k.tot / k.gasistas : NaN,
    atingimento: k.meta ? (k.metaExec / k.meta) * 100 : NaN,
    segOfensor: maior(seg),
    motivoOfensor: maior(mot),
    receita,
    receitaPerdida,
    margem: receita - k.tot,
    margemPct: receita ? ((receita - k.tot) / receita) * 100 : NaN,
    semPreco,
    tiposSemPreco,
  };
}

export interface LinhaGasista {
  chave: string;
  g: string;
  c: string;
  contratos: string;
  t: number;
  e: number;
  n: number;
  pn: number;
  sal: number;
  comb: number;
  ped: number;
  out: number;
  tot: number;
  cpe: number;
  meta: number;
  metaExec: number;
  at: number;
  nsE: number;
  nsT: number;
  desperdicio: number;
  receita: number;
  margem: number;
  motivos: Map<string, number>;
  cidadesNexec: Map<string, number>;
}

/** Uma linha por gasista (ou por gasista + contrato). */
export function porGasista(r: Recorte, separarContrato = false): LinhaGasista[] {
  const chaveDe = (o: { c: string; g: string }) => (separarContrato ? o.c + '|' + o.g : o.g);
  type Acc = Omit<LinhaGasista, 'contratos' | 'pn' | 'cpe' | 'at' | 'desperdicio' | 'nsE' | 'nsT' | 'metaExec' | 'receita' | 'margem'> & { cs: Set<string>; mk: Set<string> };
  const m = new Map<string, Acc>();
  const pegar = (o: { c: string; g: string }) => {
    const chave = chaveDe(o);
    let x = m.get(chave);
    if (!x) {
      x = { chave, g: o.g, c: o.c, cs: new Set(), mk: new Set(), t: 0, e: 0, n: 0, sal: 0, comb: 0, ped: 0, out: 0, tot: 0, meta: 0, motivos: new Map(), cidadesNexec: new Map() };
      m.set(chave, x);
    }
    return x;
  };
  for (const n of r.nf) {
    const x = pegar(n);
    x.cs.add(n.c);
    x.t++;
    if (n.s === 'EXEC') x.e++;
    else {
      x.n++;
      inc(x.motivos, n.m || 'Sem motivo informado');
      inc(x.cidadesNexec, n.ci);
    }
  }
  for (const c of r.custos) {
    const x = pegar(c);
    x.cs.add(c.c);
    x.sal += c.sal; x.comb += c.comb; x.ped += c.ped; x.out += c.out; x.tot += c.tot;
    if (c.meta > 0) { x.meta += c.meta; x.mk.add(c.c + '|' + c.g); }
  }
  const cont = new Map<string, { T: number; E: number; R: number }>();
  for (const n of r.ns) {
    const k = chaveDe(n);
    let x = cont.get(k);
    if (!x) cont.set(k, (x = { T: 0, E: 0, R: 0 }));
    x.T++;
    if (n.s === 'EXEC') {
      x.E++;
      if (!isNaN(n.v)) x.R += n.v;
    }
  }
  const eb = execPorChave(r.ns);
  return [...m.values()]
    .filter((x) => x.t > 0 || x.tot > 0)
    .map((x) => {
      const q = cont.get(x.chave) || { T: 0, E: 0, R: 0 };
      let metaExec = 0;
      for (const k of x.mk) metaExec += eb.get(k) || 0;
      const { cs, mk: _mk, ...resto } = x;
      void _mk;
      return {
        ...resto,
        contratos: [...cs].sort().join(' / '),
        nsT: q.T,
        nsE: q.E,
        metaExec,
        pn: x.t ? (x.n / x.t) * 100 : NaN,
        cpe: q.E ? x.tot / q.E : NaN,
        at: x.meta ? (metaExec / x.meta) * 100 : NaN,
        desperdicio: q.T ? (x.tot * (q.T - q.E)) / q.T : NaN,
        receita: q.R,
        margem: q.R - x.tot,
      };
    });
}

export interface Grupo {
  chave: string;
  t: number;
  e: number;
  n: number;
  pn: number;
  contratos: string;
  seg: Map<string, number>;
  tipo: Map<string, number>;
  gasNexec: Map<string, number>;
  motivos: Map<string, number>;
  cidNexec: Map<string, number>;
  receita: number;
  receitaPerdida: number;
}

export function agrupar(notas: Nota[], campo: 'sg' | 'ci' | 't' | 'g' | 'm'): Grupo[] {
  const m = new Map<string, Grupo & { cs: Set<string> }>();
  for (const n of notas) {
    const k = n[campo] || '—';
    let x = m.get(k);
    if (!x) m.set(k, (x = { chave: k, t: 0, e: 0, n: 0, pn: 0, contratos: '', cs: new Set(), seg: new Map(), tipo: new Map(), gasNexec: new Map(), motivos: new Map(), cidNexec: new Map(), receita: 0, receitaPerdida: 0 }));
    x.t++;
    x.cs.add(n.c);
    inc(x.seg, n.sg);
    inc(x.tipo, n.t);
    if (n.s === 'EXEC') {
      x.e++;
      if (!isNaN(n.v)) x.receita += n.v;
    } else {
      x.n++;
      if (!isNaN(n.v)) x.receitaPerdida += n.v;
      inc(x.gasNexec, n.g);
      inc(x.motivos, n.m || 'Sem motivo informado');
      inc(x.cidNexec, n.ci);
    }
  }
  return [...m.values()].map(({ cs, ...x }) => ({ ...x, pn: x.t ? (x.n / x.t) * 100 : NaN, contratos: [...cs].sort().join(' / ') }));
}

/** Soma de custos por contrato (para o gráfico de composição). */
export function custosPorContrato(r: Recorte) {
  const out: Record<string, { sal: number; comb: number; ped: number; out: number; tot: number; e: number }> = {
    INTERIOR: { sal: 0, comb: 0, ped: 0, out: 0, tot: 0, e: 0 },
    VALE: { sal: 0, comb: 0, ped: 0, out: 0, tot: 0, e: 0 },
  };
  for (const c of r.custos) {
    const a = out[c.c];
    if (!a) continue;
    a.sal += c.sal; a.comb += c.comb; a.ped += c.ped; a.out += c.out; a.tot += c.tot;
  }
  for (const n of r.ns) if (n.s === 'EXEC' && out[n.c]) out[n.c].e++;
  return out;
}

export function decodificar(b: { dic: string[]; linhas: [string, string, 0 | 1, 0 | 1, number, number, number, number, number, number?][]; custos: Custo[]; precos?: Preco[]; de: string; ate: string; geradoEm: string }): Dados {
  const D = b.dic;
  const precos = b.precos ?? [];
  const notas = b.linhas.map((r) => ({ n: r[0], d: r[1], c: r[2] ? 'VALE' : 'INTERIOR', s: r[3] ? 'NEXEC' : 'EXEC', t: D[r[4]], ci: D[r[5]], g: D[r[6]], sg: D[r[7]], m: D[r[8]], v: NaN, sv: r[9] !== undefined ? D[r[9]] || undefined : undefined }) as Nota);
  valorarNotas(notas, precos);
  return {
    de: b.de,
    ate: b.ate,
    geradoEm: b.geradoEm,
    custos: b.custos,
    precos,
    notas,
  };
}
