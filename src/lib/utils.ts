import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "2026-03-10T14:22:00" → "10/03/2026" (sem conversão de fuso: o servidor já envia em America/Sao_Paulo). */
export function fmtData(iso?: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

export function fmtDataHora(iso?: string | null): string {
  if (!iso) return '—';
  return `${fmtData(iso)} ${iso.slice(11, 16)}`;
}

export function fmtNum(n?: number | null): string {
  if (n === null || n === undefined) return '—';
  return n.toLocaleString('pt-BR');
}

export function fmtPct(n?: number | null, casas = 1): string {
  if (n === null || n === undefined) return '—';
  return `${n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const NOMES_MESES = MESES;

export function primeiroNome(nome: string) {
  return nome.split(/\s+/)[0] ?? nome;
}

export function iniciais(nome: string) {
  const p = nome.replace(/[–-]/g, ' ').split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

export function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const _brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const _brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export const ok = (v: unknown): v is number => typeof v === 'number' && isFinite(v);
/** R$ 1.234,56 (— quando não há valor). */
export const fmtBRL = (v?: number | null) => (ok(v) ? _brl.format(v) : '—');
/** R$ 12 mil / R$ 1,2 mi (eixos de gráfico). */
export const fmtBRLCurto = (v?: number | null) => {
  if (!ok(v)) return '';
  if (Math.abs(v) >= 1e6) return `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (Math.abs(v) >= 1e4) return `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`;
  return _brl0.format(v);
};
export const fmtInt = (v?: number | null) => (ok(v) ? Math.round(v).toLocaleString('pt-BR') : '—');
export const fmtP = (v?: number | null) => (ok(v) ? `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : '—');

/** "R$ 1.234,56", "1.234,56", "1234.56" → número. */
export function lerNumeroBR(v: unknown): number {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v ?? '').replace(/R\$|\s|\u00a0/g, '');
  if (!s || s === '-') return 0;
  const neg = /^\(.*\)$/.test(s) || s.startsWith('-');
  s = s.replace(/[()-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? (neg ? -n : n) : 0;
}
