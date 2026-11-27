/** Datas sempre como texto "AAAA-MM-DD" (sem fuso), como vêm do servidor. */

const pad = (n: number) => String(n).padStart(2, '0');

export function isoDe(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}
const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const deUtc = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
export const somarDias = (iso: string, n: number) => deUtc(utc(iso) + n * 864e5);
export const diasEntre = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 864e5);
export const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const fmtD = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
export const fmtDc = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—');
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Lê datas de planilhas: 26/11/2026, 2026-11-26, 26.11.26, número de série do Excel ou Date. */
export function lerData(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : isoDe(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === 'number') return v > 20000 && v < 80000 ? deUtc(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5) : null;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return isoDe(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (m) {
    let y = +m[3];
    if (y < 100) y += 2000;
    return isoDe(y, +m[2], +m[1]);
  }
  if (/^\d{5}([.,]\d+)?$/.test(s)) return lerData(parseFloat(s.replace(',', '.')));
  return null;
}

export const sobreposicao = (a1: string, a2: string, b1: string, b2: string) => {
  const s = a1 > b1 ? a1 : b1;
  const e = a2 < b2 ? a2 : b2;
  return s > e ? 0 : diasEntre(s, e) + 1;
};

// ---------------------------------------------------------------- ciclos e agrupamentos

function mesSeguinte(iso: string) {
  let y = +iso.slice(0, 4), m = +iso.slice(5, 7) + 1;
  if (m > 12) {
    m = 1;
    y++;
  }
  return isoDe(y, m, +iso.slice(8, 10))!;
}
export function inicioCiclo(iso: string, dia: number) {
  let y = +iso.slice(0, 4), m = +iso.slice(5, 7);
  if (+iso.slice(8, 10) < dia) {
    m--;
    if (m < 1) {
      m = 12;
      y--;
    }
  }
  return isoDe(y, m, dia)!;
}
export function ciclo(iso: string, dia: number) {
  const de = inicioCiclo(iso, dia);
  return { de, ate: somarDias(mesSeguinte(de), -1) };
}
function inicioSemana(iso: string) {
  const dow = (new Date(utc(iso)).getUTCDay() + 6) % 7;
  return somarDias(iso, -dow);
}

export type Granularidade = 'auto' | 'dia' | 'semana' | 'mes' | 'ciclo';
export const ROTULO_GRAN: Record<Exclude<Granularidade, 'auto'>, string> = { dia: 'dia', semana: 'semana', mes: 'mês', ciclo: 'ciclo' };

export function resolverGran(g: Granularidade, de: string, ate: string): Exclude<Granularidade, 'auto'> {
  if (g !== 'auto') return g;
  const n = diasEntre(de, ate) + 1;
  return n <= 31 ? 'dia' : n <= 100 ? 'semana' : 'ciclo';
}

export interface Faixa {
  chave: string;
  de: string;
  ate: string;
  rotulo: string;
}

export function chaveFaixa(iso: string, g: Exclude<Granularidade, 'auto'>, dia: number) {
  if (g === 'dia') return iso;
  if (g === 'semana') return inicioSemana(iso);
  if (g === 'mes') return iso.slice(0, 8) + '01';
  return inicioCiclo(iso, dia);
}

/** Faixas (dias, semanas, meses ou ciclos) que cobrem o período, recortadas nas pontas. */
export function faixas(de: string, ate: string, g: Exclude<Granularidade, 'auto'>, dia: number): Faixa[] {
  const out: Faixa[] = [];
  let k = chaveFaixa(de, g, dia), guarda = 0;
  while (k <= ate && guarda++ < 500) {
    const fim = g === 'dia' ? k : g === 'semana' ? somarDias(k, 6) : somarDias(mesSeguinte(k), -1);
    const a = k < de ? de : k, b = fim > ate ? ate : fim;
    const parcial = a !== k || b !== fim;
    const rotulo = g === 'dia' ? fmtDc(k) : g === 'mes' ? `${MESES_CURTOS[+k.slice(5, 7) - 1]}/${k.slice(2, 4)}${parcial ? '*' : ''}` : `${fmtDc(a)}${g === 'semana' ? '–' : ' a '}${fmtDc(b)}`;
    out.push({ chave: k, de: a, ate: b, rotulo });
    k = somarDias(fim, 1);
  }
  return out;
}

// ---------------------------------------------------------------- atalhos de período

export type Atalho = 'personalizado' | 'tudo' | 'hoje' | 'ontem' | '7d' | '30d' | 'mes' | 'mesant' | 'ciclo' | 'cicloant' | 'ano';
export const ATALHOS: { v: Atalho; rotulo: string }[] = [
  { v: 'tudo', rotulo: 'Todo o histórico' },
  { v: 'hoje', rotulo: 'Hoje' },
  { v: 'ontem', rotulo: 'Ontem' },
  { v: '7d', rotulo: 'Últimos 7 dias' },
  { v: '30d', rotulo: 'Últimos 30 dias' },
  { v: 'mes', rotulo: 'Mês atual' },
  { v: 'mesant', rotulo: 'Mês anterior' },
  { v: 'ciclo', rotulo: 'Ciclo atual' },
  { v: 'cicloant', rotulo: 'Ciclo anterior' },
  { v: 'ano', rotulo: 'Ano atual' },
];

export function faixaAtalho(a: Atalho, dia: number): { de: string; ate: string } | null {
  const t = hoje();
  switch (a) {
    case 'tudo':
      return { de: '', ate: '' };
    case 'hoje':
      return { de: t, ate: t };
    case 'ontem': {
      const y = somarDias(t, -1);
      return { de: y, ate: y };
    }
    case '7d':
      return { de: somarDias(t, -6), ate: t };
    case '30d':
      return { de: somarDias(t, -29), ate: t };
    case 'mes':
      return { de: t.slice(0, 8) + '01', ate: t };
    case 'mesant': {
      const f = somarDias(t.slice(0, 8) + '01', -1);
      return { de: f.slice(0, 8) + '01', ate: f };
    }
    case 'ciclo': {
      const c = ciclo(t, dia);
      return { de: c.de, ate: t < c.ate ? t : c.ate };
    }
    case 'cicloant':
      return ciclo(somarDias(inicioCiclo(t, dia), -1), dia);
    case 'ano':
      return { de: t.slice(0, 4) + '-01-01', ate: t };
  }
  return null;
}

export function atalhoAtual(de: string, ate: string, dia: number): Atalho {
  if (!de && !ate) return 'tudo';
  for (const a of ATALHOS) {
    if (a.v === 'tudo') continue;
    const r = faixaAtalho(a.v, dia);
    if (r && r.de === de && r.ate === ate) return a.v;
  }
  return 'personalizado';
}
