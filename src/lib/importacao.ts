/**
 * Leitura das planilhas no navegador (Excel .xlsx/.xls, CSV, TXT ou texto colado):
 * reconhece pelos cabeçalhos se cada aba é a BASE DE NOTAS ou a TABELA DE CUSTOS.
 */
import { lerData } from './datas';
import { lerNumeroBR } from './utils';
import type { Contrato } from './types';
import { ehCidadeDoVale } from './regioes';

export const ALIASES: Record<string, string[]> = {
  nota: ['nota', 'n nota', 'no nota', 'numero nota', 'numero da nota', 'nota de servico', 'nota servico', 'n da nota', 'ordem'],
  status: ['status usuario', 'status do usuario', 'status usuario nota', 'status', 'situacao', 'status ordem', 'status da ordem'],
  // Mês da nota = data de encerramento; sem encerramento, vale o "Início desejado"
  des: ['inicio desejado', 'data desejada', 'inicio desej'],
  d: ['data encermto', 'data encerramento', 'data encerramto', 'fim avaria', 'fim da avaria', 'data fim avaria', 'data de fim avaria', 'data conclusao', 'data de conclusao', 'data execucao', 'data de execucao', 'data atendimento', 'data baixa', 'dt conclusao', 'data da nota', 'data', 'data criacao', 'data de criacao', 'dt'],
  tipo: ['txt code codif', 'tipo de nota', 'tipo nota', 'tipo de servico', 'tipo servico', 'tipo do servico', 'servico', 'tipo', 'descricao servico', 'descricao do servico', 'atividade', 'txt code', 'code codif'],
  cidade: ['cidade', 'municipio', 'localidade', 'local'],
  gas: ['gasista', 'tecnico', 'executor', 'denom executor', 'colaborador', 'nome gasista', 'nome do gasista', 'funcionario'],
  seg: ['seguimento', 'segmento'],
  mot: ['contexto', 'motivo', 'motivo nexec', 'contexto nexec', 'contexto motivo nexec', 'motivo nao execucao', 'observacao', 'obs', 'justificativa'],
  contrato: ['contrato', 'regional', 'contrato regional'],
  ini: ['inicio', 'data inicio', 'data de inicio', 'inicio vigencia', 'vigencia inicio', 'data inicial', 'inicio do periodo', 'de'],
  fim: ['fim', 'data fim', 'data final', 'fim vigencia', 'vigencia fim', 'fim do periodo', 'ate', 'termino'],
  periodo: ['periodo', 'ciclo', 'competencia', 'vigencia'],
  sal: ['media salarial', 'media salarial r', 'salario medio', 'salario', 'salario base', 'salario base encargos', 'salario encargos', 'salario e encargos', 'salario base e encargos', 'encargos'],
  comb: ['combustivel', 'gasto combustivel', 'gasto com combustivel'],
  ped: ['pedagio', 'gasto pedagio', 'gasto com pedagio'],
  out: ['outras', 'outras despesas', 'outras despesas operacionais', 'outras desp', 'outros', 'despesas operacionais'],
  loc: ['locacao de veiculo', 'locacao de veiculo r', 'locacao veiculo', 'locacao', 'aluguel de veiculo', 'aluguel veiculo'],
  svc: ['txt code prob', 'txt code prob.', 'txtcode prob', 'code prob', 'codigo problema', 'codigo do problema', 'servico executado'],
  qtd: ['quantidade', 'qtd', 'qtde', 'texto'],
  meta: ['meta', 'meta ci', 'ci', 'produtividade esperada', 'meta ci produtividade esperada'],
  valor: ['valor', 'preco', 'valor unitario', 'preco unitario', 'valor comgas', 'valor pago', 'valor por servico', 'preco comgas', 'tarifa', 'valor r'],
};
export const ROTULO_CAMPO: Record<string, string> = { nota: 'Nota', status: 'Status', d: 'Data (encerramento)', des: 'Início desejado', tipo: 'Tipo de serviço', cidade: 'Cidade', gas: 'Gasista', seg: 'Seguimento', mot: 'Motivo NEXEC', contrato: 'Contrato', ini: 'Início', fim: 'Fim', periodo: 'Período', valor: 'Valor', sal: 'Salário', comb: 'Combustível', ped: 'Pedágio', out: 'Outras', loc: 'Locação de veículo', svc: 'Serviço executado', qtd: 'Quantidade', meta: 'Meta CI' };

const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const up = (s: unknown) => String(s ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
const txt = (s: unknown) => (s instanceof Date ? s.toISOString().slice(0, 10) : String(s ?? '').trim());

/** "EXEC MEXE PCLI", "NEXE MNEX REGM PCLI", "EPRO MENT PCLI"… */
const CODIGO_STATUS = /^(EXEC|NEXEC|[A-Z]{4})(\s+[A-Z]{4})*$/;
/** Serviço tem "(D)"/"(I)" na frente ou começa com um verbo; o resto (TUBO, PISCANO, REGULADOR…) é material. */
const ehServico = (t: string) => /^\(/.test(t) || /^(AVISO|INSTALAR|INST\b|LIGAR|DESLIGAR|TROCAR|EXECUTAR|VERIFICAR|CONVERTER|COLOCAR|RETIRAR|ABRIR|FECHAR|PLUGAR|SUBSTITUIR|BLOQUEAR|DESBLOQUEAR|RELIGAR|VISTORIA)\b/i.test(t);

export function mapearCabecalho(hdr: unknown[]) {
  const H = hdr.map(norm), map: Record<string, number> = {}, usados = new Set<number>();
  for (const f in ALIASES)
    for (const a of ALIASES[f]) {
      const i = H.findIndex((h, j) => !usados.has(j) && h === a);
      if (i >= 0) {
        map[f] = i;
        usados.add(i);
        break;
      }
    }
  for (const f in ALIASES) {
    if (map[f] !== undefined) continue;
    const i = H.findIndex((h, j) => !usados.has(j) && !!h && ALIASES[f].some((a) => a.length >= 5 && (h.includes(a) || (h.length >= 6 && a.includes(h)))));
    if (i >= 0) {
      map[f] = i;
      usados.add(i);
    }
  }
  return map;
}

export function contratoDe(v: unknown, padrao: Contrato | null): Contrato | null {
  const n = norm(v);
  if (!n) return padrao;
  if (n.includes('vale')) return 'VALE';
  if (n.includes('int')) return 'INTERIOR';
  return padrao;
}

/** "16.10 a 15.11", "16/10/2026 a 15/11/2026" → vigência. */
export function lerPeriodo(s: unknown, ref: string) {
  const t = [...String(s ?? '').matchAll(/(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/g)];
  if (t.length < 2) return null;
  const ry = +ref.slice(0, 4);
  const ano = (x: string | undefined, fb: number) => (x ? (+x < 100 ? +x + 2000 : +x) : fb);
  const pad = (n: number) => String(n).padStart(2, '0');
  let y1 = ano(t[0][3], ry);
  if (!t[0][3] && `${y1}-${pad(+t[0][2])}-${pad(+t[0][1])}` > ref) y1--;
  const de = `${y1}-${pad(+t[0][2])}-${pad(+t[0][1])}`;
  let y2 = ano(t[1][3], y1);
  if (!t[1][3] && +t[1][2] < +t[0][2]) y2++;
  const ate = `${y2}-${pad(+t[1][2])}-${pad(+t[1][1])}`;
  return lerData(de) && lerData(ate) && ate >= de ? { de, ate } : null;
}

/** [nota, data, status, tipo, cidade, gasista, seguimento, motivo, contrato, serviços?] — serviços: "descrição×qtd|…" */
export type LinhaNota = [string, string, 'EXEC' | 'NEXEC', string, string, string, string, string, Contrato, string?];
export interface LinhaCusto {
  gasista: string;
  contrato: Contrato;
  inicio: string;
  fim: string;
  salario: number;
  combustivel: number;
  pedagio: number;
  outras: number;
  meta: number;
}

export interface LinhaPreco {
  tipo: string;
  contrato: '' | Contrato;
  valor: number;
  inicio: string;
  fim: string;
}

export interface Analise {
  nome: string;
  tipo: 'notas' | 'custos' | 'precos' | 'servicos' | null;
  /** Abas "COM SERVIÇO": [nota, serviço executado, quantidade]. */
  servicos: [string, string, number][];
  erro?: string;
  mapa: Record<string, number>;
  cabecalho: unknown[];
  linhaCabecalho: number;
  notas: LinhaNota[];
  custos: LinhaCusto[];
  ignoradas: number;
  /** Notas ainda em andamento (EPRO…) — ficam fora até serem encerradas. */
  emAndamento: number;
  /** Linhas de material embaixo da nota (não são serviço). */
  materiais: number;
  semData: number;
  semContrato: number;
  semVigencia: number;
  porCadastro: number;
  porCidade: number;
  precos: LinhaPreco[];
  de: string;
  ate: string;
}

export interface Padroes {
  /** 'AUTO' = cadastro do gasista, depois a cidade (Vale do Paraíba = VALE), depois INTERIOR. */
  contrato: Contrato | 'AUTO';
  /** Contrato cadastrado de cada gasista (Administração › Gasistas e contratos). */
  contratoGasista?: Map<string, Contrato>;
  data: string;
  vigencia: { de: string; ate: string };
}

/** Analisa uma tabela (linhas × colunas) e devolve as linhas normalizadas. */
export function analisarTabela(nome: string, linhas: unknown[][], p: Padroes): Analise {
  const r: Analise = { nome, tipo: null, mapa: {}, cabecalho: [], linhaCabecalho: -1, notas: [], custos: [], precos: [], servicos: [], ignoradas: 0, emAndamento: 0, materiais: 0, semData: 0, semContrato: 0, semVigencia: 0, porCadastro: 0, porCidade: 0, de: '', ate: '' };
  linhas = linhas.filter((l) => l.some((c) => String(c ?? '').trim() !== ''));
  let melhor = 0;
  for (let i = 0; i < Math.min(15, linhas.length); i++) {
    const m = mapearCabecalho(linhas[i]);
    const n = Object.keys(m).length;
    if (n > melhor) {
      melhor = n;
      r.mapa = m;
      r.linhaCabecalho = i;
      r.cabecalho = linhas[i];
    }
  }
  if (melhor < 2) return { ...r, erro: 'Cabeçalhos não reconhecidos.' };
  const m = r.mapa;
  const temCusto = ['sal', 'comb', 'ped', 'out', 'loc'].some((k) => m[k] !== undefined);
  r.tipo = m.svc !== undefined && m.nota !== undefined && m.status === undefined ? 'servicos' : m.status !== undefined ? 'notas' : temCusto && m.gas !== undefined ? 'custos' : m.valor !== undefined && m.tipo !== undefined && m.gas === undefined ? 'precos' : null;
  if (!r.tipo) return { ...r, erro: 'Falta a coluna de Status (EXEC/NEXEC) para notas, Gasista + Salário/Combustível/Pedágio para custos, ou Tipo de serviço + Valor para a tabela de preços.' };
  if (r.tipo === 'notas' && m.gas === undefined) return { ...r, erro: 'A base de notas precisa da coluna GASISTA.' };
  const cel = (l: unknown[], k: string) => (m[k] === undefined ? '' : l[m[k]]);
  if (r.tipo === 'servicos') {
    for (const l of linhas.slice(r.linhaCabecalho + 1)) {
      const nota = txt(cel(l, 'nota'));
      const sv = String(cel(l, 'svc') ?? '').replace(/\s+/g, ' ').trim();
      const q = m.qtd !== undefined ? lerNumeroBR(cel(l, 'qtd')) : 1;
      if (!nota || !sv || !(q > 0)) {
        r.ignoradas++;
        continue;
      }
      r.servicos.push([nota, sv, q]);
    }
    return r;
  }
  // nome da aba ("VALE", "INTERIOR COM SERVIÇO", "CUSTO OPERACIONAL VALE") também diz o contrato
  const nomeAba = norm(nome);
  const cAba: Contrato | null = /\bvale\b/.test(nomeAba) ? 'VALE' : /\binterior\b/.test(nomeAba) ? 'INTERIOR' : null;
  for (const l of linhas.slice(r.linhaCabecalho + 1)) {
    const cLido = (m.contrato !== undefined ? contratoDe(cel(l, 'contrato'), null) : null) ?? (r.tipo !== 'precos' ? cAba : null);
    let c: Contrato = cLido ?? (p.contrato === 'AUTO' ? 'INTERIOR' : p.contrato);
    let origem: 'coluna' | 'cadastro' | 'cidade' | 'padrao' = cLido ? 'coluna' : 'padrao';
    if (!cLido && p.contrato === 'AUTO' && r.tipo !== 'precos') {
      const doCadastro = p.contratoGasista?.get(up(cel(l, 'gas')));
      if (doCadastro) {
        c = doCadastro;
        origem = 'cadastro';
      } else if (r.tipo === 'notas' && ehCidadeDoVale(String(cel(l, 'cidade') ?? ''))) {
        c = 'VALE';
        origem = 'cidade';
      }
    }
    const contar = () => {
      if (origem === 'cadastro') r.porCadastro++;
      else if (origem === 'cidade') r.porCidade++;
      else if (origem === 'padrao') r.semContrato++;
    };
    if (r.tipo === 'precos') {
      const tipo = up(cel(l, 'tipo'));
      const valor = lerNumeroBR(cel(l, 'valor'));
      if (!tipo || !(valor > 0)) {
        r.ignoradas++;
        continue;
      }
      r.precos.push({ tipo, contrato: cLido ?? '', valor, inicio: lerData(cel(l, 'ini')) ?? '', fim: lerData(cel(l, 'fim')) ?? '' });
      continue;
    }
    if (r.tipo === 'notas') {
      const bruto = String(cel(l, 'status') ?? '').trim();
      const st = norm(bruto);
      let s: 'EXEC' | 'NEXEC' | null;
      if (CODIGO_STATUS.test(bruto.toUpperCase())) {
        // SAP Comgás: 1º código = status da nota (EXEC executada, NEXE não executada, EPRO em andamento…)
        const t = bruto.toUpperCase().split(/\s+/)[0];
        s = t === 'EXEC' ? 'EXEC' : t === 'NEXE' || t === 'NEXEC' ? 'NEXEC' : null;
        if (!s) {
          r.emAndamento++;
          continue;
        }
      } else {
        s = /\bnexec\b|n exec|nao exec/.test(st) || st.startsWith('nexec') ? 'NEXEC' : st.includes('exec') ? 'EXEC' : null;
        // linha de serviço/material embaixo da nota (planilha com tudo numa aba só)
        const nota = txt(cel(l, 'nota'));
        if (nota && bruto && !txt(cel(l, 'gas')) && (!s || /^\(/.test(bruto))) {
          if (ehServico(bruto)) r.servicos.push([nota, bruto.replace(/\s+/g, ' '), 1]);
          else r.materiais++;
          continue;
        }
        if (!s) {
          r.ignoradas++;
          continue;
        }
      }
      contar();
      let d = (m.d !== undefined ? lerData(cel(l, 'd')) : null) ?? (m.des !== undefined ? lerData(cel(l, 'des')) : null);
      if (!d) {
        d = p.data;
        r.semData++;
      }
      if (!r.de || d < r.de) r.de = d;
      if (!r.ate || d > r.ate) r.ate = d;
      r.notas.push([txt(cel(l, 'nota')), d, s, up(cel(l, 'tipo')) || 'NÃO INFORMADO', up(cel(l, 'cidade')) || 'NÃO INFORMADO', up(cel(l, 'gas')) || 'NÃO INFORMADO', up(cel(l, 'seg')) || 'SEM SEGUIMENTO', s === 'NEXEC' ? txt(cel(l, 'mot')).replace(/\s+/g, ' ') : '', c]);
    } else {
      const g = up(cel(l, 'gas'));
      if (!g) {
        r.ignoradas++;
        continue;
      }
      contar();
      let de = lerData(cel(l, 'ini')), ate = lerData(cel(l, 'fim'));
      if ((!de || !ate) && txt(cel(l, 'periodo'))) {
        const v = lerPeriodo(cel(l, 'periodo'), p.data);
        if (v) {
          de = de || v.de;
          ate = ate || v.ate;
        }
      }
      if (!de || !ate) {
        de = p.vigencia.de;
        ate = p.vigencia.ate;
        r.semVigencia++;
      }
      if (de > ate) [de, ate] = [ate, de];
      if (!r.de || de < r.de) r.de = de;
      if (!r.ate || ate > r.ate) r.ate = ate;
      r.custos.push({ gasista: g, contrato: c, inicio: de, fim: ate, salario: lerNumeroBR(cel(l, 'sal')), combustivel: lerNumeroBR(cel(l, 'comb')), pedagio: lerNumeroBR(cel(l, 'ped')), outras: (lerNumeroBR(cel(l, 'out')) || 0) + (lerNumeroBR(cel(l, 'loc')) || 0), meta: lerNumeroBR(cel(l, 'meta')) });
    }
  }
  return r;
}

/** Texto colado do Excel (tabulação) ou CSV (; ou ,). */
export function lerTexto(texto: string): unknown[][] {
  texto = texto.replace(/^﻿/, '');
  const amostra = texto.split(/\r?\n/).filter((l) => l.trim()).slice(0, 8);
  const conta = (d: string) => amostra.reduce((a, l) => a + l.split(d).length - 1, 0);
  const d = ['\t', ';', ','].sort((a, b) => conta(b) - conta(a))[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (q) {
      if (ch === '"') {
        if (texto[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === d) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Lê um arquivo: Excel (todas as abas) ou texto. */
export async function lerArquivo(file: File): Promise<{ nome: string; linhas: unknown[][] }[]> {
  if (/\.(xlsx|xlsm|xls|ods)$/i.test(file.name)) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    return wb.SheetNames.map((n) => ({ nome: `${file.name} › ${n}`, linhas: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: '' }) }));
  }
  const buf = await file.arrayBuffer();
  let t: string;
  try {
    t = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    t = new TextDecoder('windows-1252').decode(buf);
  }
  return [{ nome: file.name, linhas: lerTexto(t) }];
}
