/**
 * Leitura da "Carteira Porto – Unigás". As colunas são achadas pelo NOME do cabeçalho, nunca pela posição.
 * O que não dá para interpretar fica vazio e vai para "A confirmar".
 */
import { norm, serialParaIso } from '@/lib/habitado/importar';
import { codigoDaSituacao } from './calculos';
import { ROTULO_ABA, type AbaCarteira, type LinhaCarteira, type PendenciaCom, type TipoCom } from './tipos';

interface Campo {
  k: keyof LinhaCarteira;
  /** Como aparece na planilha (com acento). Região/REGIÃO e TECNICO/TÉCNICO são colunas diferentes. */
  nomes: string[];
  data?: boolean;
  essencial?: boolean;
  /** Só aceita o nome exato, porque existe outra coluna quase igual. */
  exato?: boolean;
}
export const CAMPOS_CARTEIRA: Campo[] = [
  { k: 'id', nomes: ['ID', 'Processo ID'], essencial: true },
  { k: 'sit', nomes: ['Situação'], essencial: true, exato: true },
  { k: 'regiao', nomes: ['REGIÃO'], essencial: true, exato: true },
  { k: 'regiaoDet', nomes: ['Região'], exato: true },
  { k: 'sitInfra', nomes: ['SITUAÇÃO II'] },
  { k: 'execInfra', nomes: ['DATA EXECUÇÃO INFRA'], data: true },
  { k: 'tecnicoInfra', nomes: ['TECNICO'], exato: true },
  { k: 'tecnico', nomes: ['TÉCNICO'], exato: true },
  { k: 'obsAgenda', nomes: ['AGENDAMENTO'] },
  { k: 'previsao', nomes: ['Previsão de ligação'], data: true },
  { k: 'ramalAgendado', nomes: ['RAMAL AGENDADO'], data: true },
  { k: 'sitRamal', nomes: ['Situação do Ramal'] },
  { k: 'consultor', nomes: ['CONSULTOR'] },
  { k: 'engenheiro', nomes: ['ENGENHEIRO'] },
  { k: 'cep', nomes: ['CEP'] },
  { k: 'endereco', nomes: ['ENDEREÇO'] },
  { k: 'numero', nomes: ['Numero'] },
  { k: 'cidade', nomes: ['CIDADE'] },
  { k: 'cliente', nomes: ['NOME DO CLIENTE'] },
  { k: 'cnpj', nomes: ['CNPJ'] },
  { k: 'celular', nomes: ['CELULAR'] },
  { k: 'telefone', nomes: ['TELEFONE'] },
  { k: 'notaControle', nomes: ['Nota de controle', 'RM - Nota de Controle'] },
  { k: 'or', nomes: ['OR - Nota de Orçamento'] },
  { k: 'infra', nomes: ['II - Nota de Infraestrutura'] },
  { k: 'micro', nomes: ['MICRO'] },
  { k: 'pacote', nomes: ['PACOTE'] },
  { k: 'criacao', nomes: ['DATACRIAÇÃOCRM'], data: true },
  { k: 'assinatura', nomes: ['ASSINATURADOCONTRATO'], data: true },
  { k: 'validade', nomes: ['VALIDADEAUTORIZAÇÃO'], data: true },
  { k: 'rvp', nomes: ['RVP'] },
];
/** Colunas conhecidas que não são usadas (não precisam de aviso). */
const IGNORADAS = ['DATA AGENDAMENTO', 'ANO', 'MÊS', 'DATA DE AGENDAMENTO INFRA', 'Prazo Liberação da Autorizacao', 'Ass.contrato + Prazo autorização', 'LIQUIDO', 'VOLUME', 'Contratada', 'INFRA?', 'SFC', 'MÊSASS', 'Contrato'];

const compacto = (s: unknown) => norm(s).replace(/[^A-Z0-9]/g, '');
/** Texto limpo: espaço especial, traço sozinho, N/A e erros do Excel viram vazio. */
export function limpo(v: unknown): string {
  const s = String(v ?? '').replace(/[\s\u00a0\u200b]+/g, ' ').trim();
  return /^([-—–.]|#?N\/?[AD]|#.*[!?]|n[ãa]o localizado)$/i.test(s) ? '' : s;
}
/** Todas as datas de uma célula (a validade às vezes traz uma por linha). */
export function datasDaCelula(v: unknown): string[] {
  if (typeof v === 'number') return v > 20000 && v < 80000 ? [serialParaIso(Math.floor(v))] : [];
  const s = limpo(v);
  const out = [...s.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map((m) => `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`);
  if (!out.length) out.push(...[...s.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)].map((m) => m[0]));
  return out.filter((d) => !isNaN(Date.parse(d)));
}

export interface AbaLida {
  aba: AbaCarteira;
  nome: string;
  linhas: LinhaCarteira[];
  /** Colunas esperadas que não foram achadas. */
  faltando: Campo[];
  /** Cabeçalhos desconhecidos (podem ser uma coluna renomeada). */
  desconhecidas: string[];
  pendencias: PendenciaCom[];
}

export function lerAba(aba: AbaCarteira, nome: string, celulas: unknown[][]): AbaLida {
  const iCab = celulas.slice(0, 15).findIndex((l) => { const h = l.map(compacto); return h.includes('CIDADE') && h.includes('CONSULTOR'); });
  if (iCab < 0) throw new Error(`Não achei o cabeçalho da aba "${nome.trim()}".`);
  const cab = celulas[iCab].map((v) => String(v ?? '').replace(/[\s\u00a0]+/g, ' ').trim());
  const usadas = new Set<number>();
  const pos = new Map<keyof LinhaCarteira, number>();
  CAMPOS_CARTEIRA.forEach((c) => {
    const i = cab.findIndex((h, j) => !usadas.has(j) && c.nomes.includes(h));
    if (i >= 0) { pos.set(c.k, i); usadas.add(i); }
  });
  CAMPOS_CARTEIRA.filter((c) => !pos.has(c.k) && !c.exato).forEach((c) => {
    const i = cab.findIndex((h, j) => !usadas.has(j) && c.nomes.some((n) => compacto(n) === compacto(h)));
    if (i >= 0) { pos.set(c.k, i); usadas.add(i); }
  });
  const ign = new Set(IGNORADAS.map(compacto));
  const desconhecidas = cab.filter((h, j) => /[A-Za-zÀ-ú]{2}/.test(h) && !usadas.has(j) && !ign.has(compacto(h)));
  const faltando = CAMPOS_CARTEIRA.filter((c) => !pos.has(c.k));
  const pendencias: PendenciaCom[] = [];
  const linhas: LinhaCarteira[] = [];
  const vistos = new Map<string, LinhaCarteira>();
  celulas.slice(iCab + 1).forEach((l, n) => {
    const cel = (k: keyof LinhaCarteira) => (pos.has(k) ? l[pos.get(k)!] : undefined);
    const id = limpo(cel('id')).replace(/\.0$/, '');
    if (!/^\d+$/.test(id)) {
      if (limpo(cel('cliente')) || limpo(cel('sit'))) pendencias.push({ tipo: 'SEM_ID', texto: `${ROTULO_ABA[aba]}, linha ${iCab + n + 2}: processo sem ID, não importado.` });
      return;
    }
    const r = { aba } as Record<string, unknown>;
    CAMPOS_CARTEIRA.forEach((c) => {
      if (!c.data) { r[c.k] = limpo(cel(c.k)); return; }
      const ds = [...new Set(datasDaCelula(cel(c.k)))].sort();
      r[c.k] = ds[ds.length - 1] ?? null;
      if (ds.length > 1) pendencias.push({ tipo: 'DATA', o: id, texto: `Processo ${id}: "${cab[pos.get(c.k)!]}" traz ${ds.length} datas diferentes; ficou a mais recente.`, detalhe: ds.map((d) => d.split('-').reverse().join('/')).join(' · ') });
      else if (!ds.length && limpo(cel(c.k))) pendencias.push({ tipo: 'DATA', o: id, texto: `Processo ${id}: "${cab[pos.get(c.k)!]}" não é uma data; ficou vazio.`, detalhe: limpo(cel(c.k)).slice(0, 80) });
    });
    r.id = id;
    r.regiao = norm(r.regiao);
    r.pacote = norm(r.pacote);
    r.sitCod = codigoDaSituacao(r.sit as string);
    // tipo: só o que a planilha permite afirmar
    const publico = /^(MUNICIPIO|PREFEITURA)\b/.test(norm(r.cliente));
    const tipo: TipoCom = aba === 'CARTEIRA' ? (publico ? '' : 'COMERCIO') : publico ? 'ESCOLA_MUNICIPAL' : '';
    r.tipo = tipo;
    if (!tipo) pendencias.push({ tipo: 'TIPO', o: id, texto: aba === 'CARTEIRA' ? `Processo ${id}: cliente é prefeitura, mas está na Carteira Geral. É escola?` : `Processo ${id}: está em "${ROTULO_ABA[aba]}", mas o cliente não é prefeitura. Municipal, estadual ou outra?`, detalhe: `${r.endereco}, ${r.numero} · ${r.cidade}` });
    const linha = r as unknown as LinhaCarteira;
    const antes = vistos.get(id);
    if (antes) {
      pendencias.push({ tipo: 'REPETIDO', o: id, texto: `Processo ${id} aparece mais de uma vez em ${ROTULO_ABA[aba]}; ficou a primeira linha.`, detalhe: antes.sit === linha.sit ? 'Mesma situação nas duas.' : `${antes.sit} × ${linha.sit}` });
      return;
    }
    vistos.set(id, linha);
    linhas.push(linha);
  });
  return { aba, nome, linhas, faltando, desconhecidas, pendencias };
}

export interface CandidataCarteira { nome: string; visivel: boolean; processos: number; ultimaCriacao: string | null }
export interface ArquivoCarteira {
  arquivo: string;
  /** Abas "CARTEIRA GERAL" (há cópias com ponto e com espaço no fim). */
  candidatas: CandidataCarteira[];
  /** A única visível; null = a pessoa precisa escolher. */
  sugerida: string | null;
  celulas: Record<string, unknown[][]>;
  escolaMicro: string | null;
  escolaIncentivada: string | null;
}

export async function abrirCarteira(file: File): Promise<ArquivoCarteira> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const nomes = XLSX.read(buf, { type: 'array', bookSheets: true }).SheetNames;
  const gerais = nomes.filter((n) => norm(n).replace(/\.+$/, '') === 'CARTEIRA GERAL');
  const micro = nomes.find((n) => norm(n) === 'ESCOLA MICRO') ?? null;
  const incent = nomes.find((n) => norm(n) === 'ESCOLA INCENTIVADA') ?? null;
  if (!gerais.length) throw new Error('Não achei a aba "CARTEIRA GERAL". Este arquivo é a "Carteira Porto – Unigás"?');
  const ler = [...gerais, micro, incent].filter((n): n is string => !!n);
  const wb = XLSX.read(buf, { type: 'array', cellDates: false, sheets: ler });
  const celulas: Record<string, unknown[][]> = {};
  ler.forEach((n) => (celulas[n] = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: '' })));
  const candidatas = gerais.map((n) => {
    let processos = 0, ultimaCriacao: string | null = null;
    try {
      const a = lerAba('CARTEIRA', n, celulas[n]);
      processos = a.linhas.length;
      ultimaCriacao = a.linhas.reduce<string | null>((m, l) => (l.criacao && (!m || l.criacao > m) ? l.criacao : m), null);
    } catch { /* cópia em formato antigo */ }
    return { nome: n, visivel: !wb.Workbook?.Sheets?.find((s) => s.name === n)?.Hidden, processos, ultimaCriacao };
  });
  const visiveis = candidatas.filter((c) => c.visivel);
  return { arquivo: file.name, candidatas, sugerida: visiveis.length === 1 ? visiveis[0].nome : null, celulas, escolaMicro: micro, escolaIncentivada: incent };
}

export interface AnaliseCarteira {
  abas: AbaLida[];
  linhas: LinhaCarteira[];
  pendencias: PendenciaCom[];
  regioes: { nome: string; n: number }[];
  /** Impedem a gravação. */
  bloqueios: string[];
}

export function analisarCarteira(a: ArquivoCarteira, abaGeral: string): AnaliseCarteira {
  const abas = [lerAba('CARTEIRA', abaGeral, a.celulas[abaGeral])];
  if (a.escolaMicro) abas.push(lerAba('ESCOLA_MICRO', a.escolaMicro, a.celulas[a.escolaMicro]));
  if (a.escolaIncentivada) abas.push(lerAba('ESCOLA_INCENTIVADA', a.escolaIncentivada, a.celulas[a.escolaIncentivada]));
  const linhas: LinhaCarteira[] = [];
  const pendencias = abas.flatMap((x) => x.pendencias);
  const vistos = new Map<string, LinhaCarteira>();
  abas.forEach((x) => x.linhas.forEach((l) => {
    const antes = vistos.get(l.id);
    if (antes) { pendencias.push({ tipo: 'REPETIDO', o: l.id, texto: `Processo ${l.id} está em duas abas (${ROTULO_ABA[antes.aba]} e ${ROTULO_ABA[l.aba]}); ficou a primeira.` }); return; }
    vistos.set(l.id, l);
    linhas.push(l);
  }));
  const cont = new Map<string, number>();
  linhas.forEach((l) => cont.set(l.regiao, (cont.get(l.regiao) ?? 0) + 1));
  const bloqueios = abas.flatMap((x) => x.faltando.filter((c) => c.essencial).map((c) => `A coluna "${c.nomes[0]}" não foi encontrada na aba "${x.nome.trim()}". Sem ela não dá para importar.`));
  return { abas, linhas, pendencias, regioes: [...cont].filter(([n]) => n).map(([nome, n]) => ({ nome, n })).sort((p, q) => q.n - p.n), bloqueios };
}
