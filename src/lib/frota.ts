/**
 * Leitura dos arquivos de frota usados na comparação do MOPS:
 *  - KM: "Relatório de Rodagem por Veículo" do Golfleet (precisa ser POR DIA)
 *  - PEDAGIO: CSV de transações (Sem Parar/Veloe) com placa e data da transação
 *  - COMB: "Relatório Resumido de Consumo" (total do mês por placa)
 *  - HE: PDF "Horas Extras Realizadas" do Porto Net (por pessoa e dia, colunas de %)
 */
import { lerArquivo } from './importacao';
import { lerData } from './datas';
import { lerNumeroBR } from './utils';

export type TipoFrota = 'KM' | 'PEDAGIO' | 'COMB' | 'HE';
export interface LinhaFrota {
  placa?: string;
  pessoa?: string;
  dia: string;
  ate?: string;
  /** KM: km · PEDAGIO: R$ · COMB: R$ · HE: minutos totais */
  valor: number;
  /** COMB: litros · HE: minutos a 100% ou mais */
  valor2?: number;
  /** COMB: km rodados no mês segundo o cartão */
  valor3?: number;
}
export interface LeituraFrota {
  tipo: TipoFrota;
  arquivo: string;
  de: string;
  ate: string;
  linhas: LinhaFrota[];
  resumo: string;
  avisos: string[];
}

export const ROTULO_FROTA: Record<TipoFrota, string> = { KM: 'Km rodado (Golfleet)', PEDAGIO: 'Pedágio', COMB: 'Combustível', HE: 'Horas extras' };

export const normPlaca = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const ehPlaca = (p: string) => /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(p);
const num = (v: unknown) => lerNumeroBR(v);
const norm = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const minMax = (ds: string[]) => ds.reduce((a, d) => ({ de: !a.de || d < a.de ? d : a.de, ate: !a.ate || d > a.ate ? d : a.ate }), { de: '', ate: '' });
const fmtN = (n: number, c = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });

function achaCab(linhas: unknown[][], obrig: string[]) {
  for (let i = 0; i < Math.min(linhas.length, 40); i++) {
    const h = linhas[i].map(norm);
    const pos = obrig.map((o) => h.findIndex((c) => c.startsWith(norm(o))));
    if (pos.every((p) => p >= 0)) return { i, h };
  }
  return null;
}
const col = (h: string[], nome: string) => h.findIndex((c) => c.startsWith(norm(nome)));

function lerKm(arquivo: string, linhas: unknown[][]): LeituraFrota | null {
  const c = achaCab(linhas, ['Veículo', 'Período', 'Distância Percorrida']);
  if (!c) return null;
  const iP = col(c.h, 'veiculo'), iPer = col(c.h, 'periodo'), iD = col(c.h, 'distancia');
  const soma = new Map<string, LinhaFrota>();
  let mensal = 0, total = 0;
  for (const r of linhas.slice(c.i + 1)) {
    const placa = normPlaca(r[iP]);
    const per = String(r[iPer] ?? '');
    const m = per.match(/(\d{2}\/\d{2}\/\d{4}).*?até\s*(\d{2}\/\d{2}\/\d{4})/i);
    if (!placa || !m) continue;
    const d1 = lerData(m[1])!, d2 = lerData(m[2])!;
    if (d1 !== d2) { mensal++; continue; }
    const km = num(r[iD]);
    if (!(km > 0)) continue;
    const k = placa + '|' + d1;
    const l = soma.get(k) ?? soma.set(k, { placa, dia: d1, valor: 0 }).get(k)!;
    l.valor += km;
    total += km;
  }
  if (mensal && !soma.size) throw new Error('Este relatório do Golfleet está com o total do mês por veículo. Exporte o relatório de rodagem POR DIA para dar para separar antes e depois do MOPS.');
  const out = [...soma.values()];
  const { de, ate } = minMax(out.map((l) => l.dia));
  return { tipo: 'KM', arquivo, de, ate, linhas: out, resumo: `${fmtN(total)} km em ${new Set(out.map((l) => l.placa)).size} placas`, avisos: [] };
}

function lerPedagio(arquivo: string, linhas: unknown[][]): LeituraFrota | null {
  const c = achaCab(linhas, ['Tipo de transação', 'Data da Transação', 'Placa', 'Valor final']);
  if (!c) return null;
  const iT = col(c.h, 'tipo de transacao'), iD = col(c.h, 'data da transacao'), iP = col(c.h, 'placa'), iV = col(c.h, 'valor final');
  let pDe = '', pAte = '';
  for (const r of linhas.slice(0, c.i)) {
    const m = r.map((x) => String(x ?? '')).join(' ').match(/Per[ií]odo:\s*(\d{2}\/\d{2}\/\d{4})\D+(\d{2}\/\d{2}\/\d{4})/i);
    if (m) { pDe = lerData(m[1])!; pAte = lerData(m[2])!; }
  }
  const soma = new Map<string, LinhaFrota>();
  let total = 0, fora = 0, antigas = 0;
  for (const r of linhas.slice(c.i + 1)) {
    const t = norm(r[iT]);
    if (!t.includes('pedagio')) { if (t) fora++; continue; } // estacionamento, recomposição de limite…
    const placa = normPlaca(r[iP]), dia = lerData(r[iD]);
    if (!placa || !dia) continue;
    if (pDe && (dia < pDe || dia > pAte)) { antigas++; continue; }
    const v = -num(r[iV]); // passagem vem negativa, estorno positivo
    const k = placa + '|' + dia;
    const l = soma.get(k) ?? soma.set(k, { placa, dia, valor: 0 }).get(k)!;
    l.valor += v;
    total += v;
  }
  const out = [...soma.values()].map((l) => ({ ...l, valor: Math.round(l.valor * 100) / 100 }));
  const mm = minMax(out.map((l) => l.dia));
  const avisos: string[] = [];
  if (fora) avisos.push(`${fora} lançamentos que não são pedágio (estacionamento, recomposição de limite) ficaram de fora.`);
  if (antigas) avisos.push(`${antigas} passagens de antes do período do arquivo (cobradas com atraso) ficaram de fora.`);
  return { tipo: 'PEDAGIO', arquivo, de: pDe || mm.de, ate: pAte || mm.ate, linhas: out, resumo: `R$ ${fmtN(total, 2)} em ${new Set(out.map((l) => l.placa)).size} placas`, avisos };
}

function lerComb(arquivo: string, linhas: unknown[][]): LeituraFrota | null {
  const c = achaCab(linhas, ['Placa', 'Litros', 'Total (R$)']);
  if (!c) return null;
  let de = '', ate = '';
  for (const r of linhas.slice(0, c.i)) {
    const m = r.map((x) => String(x ?? '')).join(' ').match(/(\d{2}\/\d{2}\/\d{4})\s*a\s*(\d{2}\/\d{2}\/\d{4})/);
    if (m) { de = lerData(m[1])!; ate = lerData(m[2])!; }
  }
  if (!de) throw new Error('Não achei o período ("Período: 01/11/2026 a 30/11/2026") no relatório de combustível.');
  const iP = col(c.h, 'placa'), iL = col(c.h, 'litros'), iV = col(c.h, 'total (r$)'), iK = col(c.h, 'km rodados');
  const out: LinhaFrota[] = [];
  let total = 0, ignoradas = 0;
  for (const r of linhas.slice(c.i + 1)) {
    const placa = normPlaca(r[iP]);
    if (!placa) continue;
    if (!ehPlaca(placa)) { ignoradas++; continue; } // ex.: "CARTAO CORINGA"
    const v = num(r[iV]);
    out.push({ placa, dia: de, ate, valor: v, valor2: num(r[iL]), valor3: iK >= 0 ? num(r[iK]) : 0 });
    total += v;
  }
  return { tipo: 'COMB', arquivo, de, ate, linhas: out, resumo: `R$ ${fmtN(total, 2)} em ${out.length} placas (total do mês)`, avisos: ignoradas ? [`${ignoradas} cartão(ões) sem placa (ex.: cartão coringa) ficaram de fora.`] : [] };
}

/** PDF do Porto Net: cada valor cai na coluna de % cujo centro está mais perto. */
async function lerHE(file: File): Promise<LeituraFrota> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as any;
  const pdfjs: typeof import('pdfjs-dist') = g.__pdfjs ?? (await import('pdfjs-dist'));
  if (!g.__pdfjs) pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const linhas: LinhaFrota[] = [];
  let pessoa = '', colunas: { pct: number; cx: number }[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const its = (tc.items as { str: string; transform: number[]; width: number }[])
      .filter((i) => i.str.trim())
      .map((i) => ({ s: i.str.trim(), x: i.transform[4], y: Math.round(i.transform[5]), w: i.width }));
    const cab = its.filter((i) => /^\d{2,3}%$/.test(i.s));
    if (cab.length) colunas = cab.map((i) => ({ pct: parseInt(i.s), cx: i.x + i.w / 2 }));
    const porY = new Map<number, typeof its>();
    its.forEach((i) => {
      const k = [...porY.keys()].find((y) => Math.abs(y - i.y) <= 2) ?? i.y;
      (porY.get(k) ?? porY.set(k, []).get(k)!).push(i);
    });
    [...porY.entries()].sort((a, b) => b[0] - a[0]).forEach(([, l]) => {
      l.sort((a, b) => a.x - b.x);
      const mat = l.find((i) => /^\d{8}$/.test(i.s));
      if (mat && l.length >= 2 && !/\d/.test(l[l.length - 1].s)) {
        pessoa = l.filter((i) => i !== mat).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim();
        return;
      }
      const dia = l[0] && /^\d{2}\/\d{2}\/\d{4}$/.test(l[0].s) ? lerData(l[0].s) : null;
      if (!dia || !pessoa || !colunas.length) return;
      let min = 0, min100 = 0;
      l.slice(1).forEach((i) => {
        const m = i.s.match(/^(\d{1,3}):(\d{2})$/);
        if (!m) return;
        const v = +m[1] * 60 + +m[2];
        const cx = i.x + i.w / 2;
        const c = colunas.reduce((a, b) => (Math.abs(b.cx - cx) < Math.abs(a.cx - cx) ? b : a));
        min += v;
        if (c.pct >= 100) min100 += v;
      });
      if (min) linhas.push({ pessoa, dia, valor: min, valor2: min100 });
    });
  }
  if (!linhas.length) throw new Error('Não encontrei horas extras nesse PDF. Ele é o relatório "Horas Extras Realizadas" do Porto Net?');
  const itens1 = (await doc.getPage(1).then((pg) => pg.getTextContent())).items as { str: string; transform: number[] }[];
  const yPer = itens1.find((i) => /Per[ií]odo de/i.test(i.str))?.transform[5];
  const per = yPer == null ? null : itens1.filter((i) => Math.abs(i.transform[5] - yPer) <= 2).sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(' ').match(/(\d{2}\/\d{2}\/\d{4})\s*a\s*(\d{2}\/\d{2}\/\d{4})/);
  const mm = minMax(linhas.map((l) => l.dia));
  const de = per ? lerData(per[1])! : mm.de, ate = per ? lerData(per[2])! : mm.ate;
  const tot = linhas.reduce((a, l) => a + l.valor, 0);
  return { tipo: 'HE', arquivo: file.name, de, ate, linhas, resumo: `${Math.floor(tot / 60)}h${String(tot % 60).padStart(2, '0')} de ${new Set(linhas.map((l) => l.pessoa)).size} pessoas`, avisos: [] };
}

/** Descobre sozinho o tipo do arquivo pelo conteúdo. */
export async function lerArquivoFrota(file: File): Promise<LeituraFrota> {
  if (/\.pdf$/i.test(file.name)) return lerHE(file);
  if (/\.(xls|htm|html)$/i.test(file.name)) {
    const ini = new TextDecoder('latin1').decode((await file.arrayBuffer()).slice(0, 600));
    if (/Excel Workbook Frameset|<html/i.test(ini)) throw new Error('Este arquivo foi salvo como "Página da Web" e veio sem os dados. Abra no Excel e use Salvar como → Pasta de Trabalho do Excel (.xlsx).');
  }
  for (const aba of await lerArquivo(file)) {
    const r = lerKm(file.name, aba.linhas) ?? lerPedagio(file.name, aba.linhas) ?? lerComb(file.name, aba.linhas);
    if (r) {
      if (!r.linhas.length) throw new Error(`Não encontrei dados em ${file.name}.`);
      return r;
    }
  }
  throw new Error(`Não reconheci ${file.name}. Use o relatório de rodagem do Golfleet, o CSV de pedágio, o relatório resumido de combustível ou o PDF de horas extras.`);
}
