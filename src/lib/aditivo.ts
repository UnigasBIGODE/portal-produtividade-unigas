/**
 * Leitura do PDF do aditivo de preço da Comgás (Anexo A – "TABELA DE PREÇO 46000062xx - Vale/Interior - AAAA"):
 * código SAP, descrição do serviço, unidade e valor; contrato e início da vigência pelo texto do aditivo.
 */
import type { Contrato } from './types';

export interface ItemAditivo {
  cod: string;
  desc: string;
  un: string;
  valor: number;
}

export interface Aditivo {
  arquivo: string;
  contrato: Contrato | null;
  numero: string;
  inicio: string;
  reajuste: string;
  itens: ItemAditivo[];
  /** Linhas que começam com código SAP mas não foram entendidas. */
  naoLidas: string[];
  /** Ex.: o mesmo código com dois valores. */
  avisos: string[];
}

export async function linhasDoPdf(buf: ArrayBuffer): Promise<string[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as any;
  const pdfjs: typeof import('pdfjs-dist') = g.__pdfjs ?? (await import('pdfjs-dist'));
  if (!g.__pdfjs) pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const out: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pg = await doc.getPage(p);
    const tc = await pg.getTextContent();
    // páginas em paisagem vêm giradas 90°: a "linha" é o x e a posição na linha é o y
    const linhas = new Map<string, { x: number; s: string; w: number }[]>();
    for (const it of tc.items as { str: string; transform: number[]; width: number }[]) {
      if (!it.str.trim()) continue;
      const t = it.transform;
      const rot = Math.abs(t[0]) < Math.abs(t[1]);
      const lin = rot ? t[4] : t[5];
      const pos = rot ? t[5] : t[4];
      const base = (rot ? 'r' : 'h') + ':';
      const k = [...linhas.keys()].find((kk) => kk.startsWith(base) && Math.abs(Number(kk.slice(2)) - lin) <= 2) ?? base + lin;
      (linhas.get(k) ?? linhas.set(k, []).get(k)!).push({ x: pos, s: it.str, w: it.width });
    }
    [...linhas.entries()]
      .sort((a, b) => (a[0][0] === b[0][0] ? (a[0][0] === 'r' ? 1 : -1) * (Number(a[0].slice(2)) - Number(b[0].slice(2))) : a[0] < b[0] ? -1 : 1))
      .forEach(([, its]) => {
        its.sort((a, b) => a.x - b.x);
        let s = '', fim = -Infinity;
        for (const it of its) {
          s += s ? (it.x - fim > 6 ? '   ' : it.x - fim > 1 ? ' ' : '') : '';
          s += it.s;
          fim = it.x + it.w;
        }
        out.push(s.trim());
      });
  }
  return out;
}

export async function lerAditivo(file: File): Promise<Aditivo> {
  const linhas = await linhasDoPdf(await file.arrayBuffer());
  const texto = linhas.join('\n');
  const r: Aditivo = { arquivo: file.name, contrato: null, numero: '', inicio: '', reajuste: '', itens: [], naoLidas: [], avisos: [] };
  const tab = /TABELA DE PRE[ÇC]O\s+(\d+)\s*-\s*(Vale|Interior)/i.exec(texto);
  if (tab) {
    r.numero = tab[1];
    r.contrato = /vale/i.test(tab[2]) ? 'VALE' : 'INTERIOR';
  } else {
    const reg = /regi[ãa]o\s+(Vale|Interior)/i.exec(texto);
    if (reg) r.contrato = /vale/i.test(reg[1]) ? 'VALE' : 'INTERIOR';
  }
  const ini = /a partir de\s+(\d{2})\/(\d{2})\/(\d{4})/i.exec(texto);
  if (ini) r.inicio = `${ini[3]}-${ini[2]}-${ini[1]}`;
  const rj = /reajuste de\s+([\d,]+%)/i.exec(texto);
  if (rj) r.reajuste = rj[1];
  const vistos = new Set<string>();
  for (const l of linhas) {
    if (!/^\d{7}\s/.test(l)) continue;
    const m = /^(\d{7})\s+(.+?)\s+([A-Z]{1,3}\d?)\s+(\d{1,3}(?:\.\d{3})*,\d{2})$/.exec(l.replace(/\s+/g, ' '));
    if (!m) {
      r.naoLidas.push(l);
      continue;
    }
    const valor = Number(m[4].replace(/\./g, '').replace(',', '.'));
    if (vistos.has(m[1])) {
      const ja = r.itens.find((x) => x.cod === m[1])!;
      if (ja.valor !== valor) r.avisos.push(`${m[1]} ${ja.desc} aparece com dois valores (${m[4]} e ${ja.valor.toFixed(2).replace('.', ',')}) — usei ${ja.valor.toFixed(2).replace('.', ',')}; confirme.`);
      continue;
    }
    vistos.add(m[1]);
    r.itens.push({ cod: m[1], desc: m[2].trim(), un: m[3], valor });
  }
  return r;
}
