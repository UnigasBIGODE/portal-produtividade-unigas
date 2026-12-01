/**
 * Leitura dos arquivos do Habitado (no navegador):
 *  - CRONOGRAMA LNC (abas "Unigás - LNC 2026/2027"): obras, códigos diários e BP;
 *  - Controle de Obras – Habitado ("Controle Geral"): status e etapas de cada obra;
 *  - BMS PENDENTES (abas "Medições", "Pagar Débito", "Linhas Alteradas"): BMs.
 * Recebe as abas como matrizes (linhas × colunas) com valores crus (datas como número de série do Excel).
 */
import type { BM, DiaObra, EtapaKey, EtapaObra, MetaMes, Obra, Pendencia, Regiao, StatusEtapa, StatusObra } from './tipos';
import { ETAPAS, TIPOLOGIAS } from './tipos';

export interface Aba {
  nome: string;
  linhas: unknown[][];
}

// ---------------------------------------------------------------- utilitários

export const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());

/** Número de série do Excel → AAAA-MM-DD. */
export function serialParaIso(n: number): string {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5);
  return d.toISOString().slice(0, 10);
}

/** Data de uma célula (número de série, Date ou texto dd/mm/aaaa). */
export function dataCelula(v: unknown): string | null {
  if (typeof v === 'number' && v > 20000 && v < 80000) return serialParaIso(v);
  if (v instanceof Date && !isNaN(+v)) return new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())).toISOString().slice(0, 10);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(txt(v));
  if (m) {
    const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

const MESES = ['JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

/** Cidades do Vale (regra da região) — inclui as abreviações usadas no cronograma. */
const CIDADES_VALE = ['SAO JOSE DOS CAMPOS', 'SJC', 'S J CAMPOS', 'TAUBATE', 'JACAREI', 'PINDAMONHANGABA', 'PINDA', 'CAMPOS DO JORDAO', 'CAMPOS DO J', 'SUZANO'];
export const cidadeDoVale = (c: string) => CIDADES_VALE.includes(norm(c).replace(/\./g, ''));

export function regiaoDe(enc: string, municipio: string): Regiao {
  return enc === 'RN' || cidadeDoVale(municipio) ? 'VALE' : 'INTERIOR';
}

/** Normaliza endereço para casar planilhas diferentes (R/RUA, AV/AVENIDA, acentos, pontuação). */
export function chaveEndereco(endereco: string, numero: unknown): string {
  let s = ' ' + norm(endereco).replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const subs: [RegExp, string][] = [
    [/^ RUA /, ' R '],
    [/^ AVENIDA /, ' AV '],
    [/^ (PRACA|PCA|PC) /, ' PC '],
    [/^ RODOVIA /, ' ROD '],
    [/^ (LARGO|LGO) /, ' LG '],
    [/^ ALAMEDA /, ' AL '],
    [/ DOUTORA? /g, ' DR '],
    [/ (PROFESSORA?|PROFA) /g, ' PROF '],
    [/ SANTA /g, ' STA '],
    [/ SANTO /g, ' STO '],
    [/ PADRE /g, ' PE '],
    [/ GENERAL /g, ' GEN '],
    [/ MAJOR /g, ' MAJ '],
    [/ CAPITAO /g, ' CAP '],
    [/ (DE|DA|DO|DAS|DOS)(?= )/g, ''],
  ];
  subs.forEach(([re, r]) => (s = s.replace(re, r)));
  const n = String(numero ?? '').replace(/\.0$/, '').replace(/\D/g, '');
  return `${s.replace(/\s+/g, ' ').trim()}|${n}`;
}

/** Semelhança simples entre dois endereços (0–1), para sugerir o vínculo manual. */
export function semelhanca(a: string, b: string): number {
  const ta = new Set(a.split(/[ |]/).filter(Boolean));
  const tb = new Set(b.split(/[ |]/).filter(Boolean));
  let comum = 0;
  ta.forEach((t) => {
    if (tb.has(t)) comum += 1;
    else if ([...tb].some((u) => (u.length >= 2 && t.startsWith(u)) || (t.length >= 2 && u.startsWith(t)))) comum += 0.6;
  });
  return comum / Math.max(ta.size, tb.size, 1);
}

// ---------------------------------------------------------------- cronograma

export interface ResumoAba {
  aba: string;
  ano: number;
  obras: number;
  udas: number;
  semNc: number;
  linhasEquipe: number;
}

export interface AnaliseCronograma {
  obras: Obra[];
  dias: DiaObra[];
  metas: MetaMes[];
  pendencias: Pendencia[];
  porAba: ResumoAba[];
  codigosDesconhecidos: { codigo: string; vezes: number; exemplos: string[] }[];
}

const CODIGOS_CONHECIDOS = ['I', 'IC', 'AI', 'INV', 'R', 'PG', 'SP', 'CT'];

/** Código de uma célula diária. Números (inclusive "20'") viram o número de ligações programadas. */
export function codigoDia(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return String(Math.round(v));
  const s = txt(v);
  if (!s) return null;
  const n = /^(\d+)\s*'?$/.exec(s);
  if (n) return String(Number(n[1]));
  return s.toUpperCase();
}
export const ehNumero = (c: string) => /^\d+$/.test(c);
export const codigoConhecido = (c: string) => ehNumero(c) || CODIGOS_CONHECIDOS.includes(c);

function normTipologia(v: unknown, pend: (t: string) => void) {
  const s = norm(v).replace(/\s/g, '');
  if (!s) return '';
  if ((TIPOLOGIAS as readonly string[]).includes(s)) return s;
  if (s === 'HOT') return 'HOOT';
  pend(`Tipologia fora da lista: "${txt(v)}"`);
  return txt(v);
}
function normAparelhos(v: unknown, pend: (t: string) => void) {
  const s = norm(v).replace(/\s/g, '');
  if (!s) return '';
  if (s === 'FG') return 'FG';
  if (s === 'FG+AQ' || s === 'FGAQ' || s === 'FG/AQ') return 'FG+AQ';
  pend(`Aparelhos fora da lista: "${txt(v)}"`);
  return txt(v);
}
function textoCurto(v: unknown) {
  const d = dataCelula(v);
  if (d) return d;
  return txt(v).toUpperCase();
}

function idProvisorio(endereco: string, numero: string) {
  return 'PROV-' + norm(endereco + ' ' + numero).replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function lerMetas(linha: unknown[], ano: number, regiao: Regiao): MetaMes[] {
  const meses: { col: number; mes: number }[] = [];
  linha.forEach((v, i) => {
    const m = MESES.indexOf(norm(v).replace('Ç', 'C'));
    if (m >= 0 && i >= 17) meses.push({ col: i, mes: m + 1 });
  });
  return meses.map((m, k) => {
    const fim = k + 1 < meses.length ? meses[k + 1].col : linha.length;
    const out: MetaMes = { ano, regiao, mes: m.mes, rotulo: '', bp: null, realizado: null, lg: null };
    for (let c = m.col + 1; c < fim; c++) {
      const v = linha[c];
      if (v === '' || v === null || v === undefined) continue;
      const s = norm(v);
      const r = /^(BP|EST|LG)\s*(\d+)$/.exec(s);
      if (r) {
        if (r[1] === 'LG') out.lg = Number(r[2]);
        else {
          out.rotulo = r[1];
          out.bp = Number(r[2]);
        }
      } else if (typeof v === 'number' && out.realizado === null) out.realizado = v;
    }
    return out;
  });
}

export function analisarCronograma(abas: Aba[], hoje: string): AnaliseCronograma {
  const obras = new Map<string, Obra>();
  const dias = new Map<string, DiaObra>();
  const metas: MetaMes[] = [];
  const pendencias: Pendencia[] = [];
  const porAba: ResumoAba[] = [];
  const desconhecidos = new Map<string, { vezes: number; exemplos: string[] }>();
  let apostrofos = 0;

  abas
    .filter((a) => /LNC\s*\d{4}/i.test(a.nome))
    .forEach((aba) => {
      const ano = Number(/LNC\s*(\d{4})/i.exec(aba.nome)![1]);
      const L = aba.linhas;
      const resumo: ResumoAba = { aba: aba.nome, ano, obras: 0, udas: 0, semNc: 0, linhasEquipe: 0 };
      // cabeçalho de datas (linha 2)
      const datas = new Map<number, string>();
      (L[1] ?? []).forEach((v, i) => {
        if (i >= 17) {
          const d = dataCelula(v);
          if (d) datas.set(i, d);
        }
      });
      // blocos: o 2º cabeçalho ("N°" na coluna B) abre o bloco do Vale
      const linhasMeta: number[] = [];
      let inicioVale = Infinity;
      L.forEach((r, i) => {
        if (MESES.includes(norm(r?.[17]).replace('Ç', 'C'))) linhasMeta.push(i);
        if (i > 2 && norm(r?.[1]) === 'N°' && i < inicioVale) {
          inicioVale = i;
          // confere o 2º cabeçalho de datas com o da linha 2
          const dif: string[] = [];
          (r ?? []).forEach((v, c) => {
            const d = dataCelula(v);
            const d0 = datas.get(c);
            if (d && d0 && d !== d0) dif.push(`${d} (deveria ser ${d0})`);
          });
          if (dif.length)
            pendencias.push({
              tipo: 'CABECALHO',
              texto: `${aba.nome}, linha ${i + 1}: o cabeçalho de datas do bloco do Vale tem ${dif.length} datas diferentes da linha 2 (ex.: ${dif.slice(0, 2).join('; ')}). Usei as datas da linha 2.`,
            });
        }
      });
      linhasMeta.forEach((i, k) => {
        const regiao: Regiao = k === 0 ? 'INTERIOR' : 'VALE';
        const ms = lerMetas(L[i] ?? [], ano, regiao);
        metas.push(...ms);
        const est = ms.filter((m) => m.rotulo === 'EST');
        if (est.length) pendencias.push({ tipo: 'META', texto: `${aba.nome} (${regiao.toLowerCase()}): a meta aparece como "EST" (${est.map((m) => `${m.mes}: ${m.bp}`).join(', ')}), não "BP". Tratei como meta BP — confirmar.` });
        const semBp = ms.filter((m) => m.bp === null && m.realizado !== null && m.realizado > 0);
        if (semBp.length) pendencias.push({ tipo: 'META', texto: `${aba.nome} (${regiao.toLowerCase()}): ${semBp.length} meses têm realizado mas não têm BP na linha ${i + 1}.` });
        const lg = ms.filter((m) => m.lg !== null);
        if (lg.length) pendencias.push({ tipo: 'META', texto: `${aba.nome} (${regiao.toLowerCase()}): célula "LG" em ${lg.map((m) => `${MESES[m.mes - 1].toLowerCase()} (LG ${m.lg})`).join(', ')} — significado a confirmar; não usada.` });
      });

      for (let i = 3; i < L.length; i++) {
        const r = L[i] ?? [];
        if (linhasMeta.includes(i) || i === inicioVale) continue;
        const a = txt(r[0]);
        const b = txt(r[1]);
        const temCodigos = [...datas.keys()].some((c) => codigoDia(r[c]));
        if (!a || !b) {
          if (temCodigos && !a) resumo.linhasEquipe++;
          continue;
        }
        if (norm(a) === 'DETALHES DA OBRA' || norm(b) === 'N°') continue;
        const pendCampo = (t: string) => pendencias.push({ tipo: 'CAMPO', texto: `${aba.nome}, linha ${i + 1} (${a}, ${b}): ${t}` });
        const nc = txt(r[15]).replace(/\.0$/, '');
        const numero = b.replace(/\.0$/, '');
        const enc = norm(r[16]);
        const municipio = txt(r[13]);
        const bloco: Regiao = i > inicioVale ? 'VALE' : 'INTERIOR';
        const udas = typeof r[2] === 'number' ? r[2] : Number(txt(r[2])) || null;
        const id = nc || idProvisorio(a, numero);
        resumo.obras++;
        resumo.udas += udas ?? 0;
        if (!nc) {
          resumo.semNc++;
          pendencias.push({ tipo: 'SEM_NC', texto: `${a}, ${numero} (${municipio || 'sem município'}) não tem Nota de Controle — criada com chave provisória ${id}.`, o: id });
        }
        const nova: Obra = {
          id,
          nc,
          provisoria: !nc,
          endereco: a,
          numero,
          udas,
          tipologia: normTipologia(r[3], pendCampo),
          aparelhos: normAparelhos(r[4], pendCampo),
          gasOn: dataCelula(r[5]),
          ligacao: dataCelula(r[6]),
          ramal: textoCurto(r[7]),
          rp: textoCurto(r[8]),
          mat: textoCurto(r[9]),
          proj: textoCurto(r[10]),
          docu: textoCurto(r[11]),
          artFinal: textoCurto(r[12]),
          municipio,
          notaInfra: txt(r[14]).replace(/\.0$/, ''),
          enc,
          regiao: regiaoDe(enc, municipio),
          bloco,
          abas: [ano],
          condominio: '',
          tecnico: '',
          status: 'PLANEJADA',
          statusOrigem: 'cronograma',
        };
        if (enc && !(enc in { W: 1, J: 1, JR: 1, T: 1, F: 1, RN: 1, R: 1 })) pendCampo(`sigla de encarregado desconhecida "${enc}"`);
        if (bloco === 'VALE' && nova.regiao === 'INTERIOR')
          pendencias.push({ tipo: 'REGIAO', texto: `${a}, ${numero} (${municipio}) está no bloco do Vale da aba ${ano}, mas pela regra (encarregado RN ou cidade do Vale) ficou como Interior — confirmar.`, o: id });
        const ja = obras.get(id);
        if (ja) {
          if (ja.abas.includes(ano)) pendencias.push({ tipo: 'DUPLICADA', texto: `${aba.nome}: a obra ${a}, ${numero} (NC ${nc}) aparece mais de uma vez — mantive a primeira linha.`, o: id });
          else {
            ja.abas.push(ano);
            (Object.keys(nova) as (keyof Obra)[]).forEach((k) => {
              const v = ja[k];
              if (v === '' || v === null) (ja as unknown as Record<string, unknown>)[k] = nova[k];
            });
          }
        } else obras.set(id, nova);

        datas.forEach((d, c) => {
          const cod = codigoDia(r[c]);
          if (!cod) return;
          if (typeof r[c] === 'string' && /^\d+\s*'$/.test(String(r[c]).trim())) apostrofos++;
          if (!codigoConhecido(cod)) {
            const x = desconhecidos.get(cod) ?? { vezes: 0, exemplos: [] };
            x.vezes++;
            if (x.exemplos.length < 4) x.exemplos.push(`${a}, ${numero} em ${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`);
            desconhecidos.set(cod, x);
          }
          const k = id + '|' + d;
          if (!dias.has(k)) dias.set(k, { o: id, d, c: cod });
        });
      }
      porAba.push(resumo);
    });

  // status inicial deduzido do cronograma (o Controle de Obras, se vier, prevalece)
  const porObra = new Map<string, DiaObra[]>();
  dias.forEach((x) => porObra.set(x.o, [...(porObra.get(x.o) ?? []), x]));
  obras.forEach((o) => {
    o.status = statusPeloCronograma(o, porObra.get(o.id) ?? [], hoje);
  });

  pendencias.push({
    tipo: 'META',
    texto: `O "realizado" ao lado do BP é uma fórmula SUBTOTAL das células numéricas do mês — ou seja, soma as ligações programadas no cronograma, não as confirmadas. ${apostrofos ? `${apostrofos} células têm número com apóstrofo (ex.: 20') e, por serem texto, NÃO entram nessa soma (aqui foram lidas como programadas).` : ''} Confirmar se o apóstrofo indica algo (ex.: não realizada).`,
  });
  const codigosDesconhecidos = [...desconhecidos].map(([codigo, x]) => ({ codigo, ...x }));
  codigosDesconhecidos.forEach((c) => pendencias.push({ tipo: 'CODIGO', texto: `Código diário "${c.codigo}" (${c.vezes}×) — não interpretado.`, detalhe: c.exemplos.join(' · ') }));

  return { obras: [...obras.values()], dias: [...dias.values()], metas, pendencias, porAba, codigosDesconhecidos };
}

export function statusPeloCronograma(o: Obra, dias: DiaObra[], hoje: string): StatusObra {
  const passados = dias.filter((d) => d.d <= hoje);
  const ligou = passados.some((d) => ehNumero(d.c)) || (!!o.ligacao && o.ligacao <= hoje);
  const infra = passados.some((d) => d.c === 'I' || d.c === 'IC');
  if (ligou) return 'LIGACAO';
  if (infra) return 'EM_INFRA';
  if (!o.notaInfra || !/\d/.test(o.notaInfra)) return 'AGUARDANDO_NOTA';
  return 'PLANEJADA';
}

/** Etapas mínimas deduzidas do cronograma (para obras fora do Controle de Obras). */
export function etapasPeloCronograma(o: Obra, dias: DiaObra[], hoje: string): EtapaObra[] {
  const infra = dias.some((d) => d.d <= hoje && (d.c === 'I' || d.c === 'IC'));
  return ETAPAS.map((e) => {
    let s: StatusEtapa = 'PENDENTE';
    if (e.k === 'NOTA_INFRA' && /\d/.test(o.notaInfra)) s = 'CONCLUIDO';
    if (e.k === 'INFRA_INI' && infra) s = 'CONCLUIDO';
    return { o: o.id, e: e.k, s, data: null, resp: e.resp, desde: hoje };
  });
}

// ---------------------------------------------------------------- Controle de Obras – Habitado

const COLS_CONTROLE: { k: EtapaKey | 'DADOS_BM' | 'BM_ENVIADO' | 'BM_APROVADO'; re: RegExp }[] = [
  { k: 'ART_INICIO', re: /^ART INICIO/ },
  { k: 'CARTA', re: /^CARTA DE PASSAGEM/ },
  { k: 'PASTA', re: /^PASTA DE OBRA/ },
  { k: 'MATERIAIS', re: /^LISTA DE MATERIA/ },
  { k: 'AVISOS', re: /^AVISOS/ },
  { k: 'INFRA_INI', re: /^INFRA EM EXECU/ },
  { k: 'ABRIGOS', re: /^PEDIDO DE ABRIGO/ },
  { k: 'INFRA_FIM', re: /^INFRA FINALIZADA/ },
  { k: 'PASTA_DEV', re: /^PASTA DEVOLVIDA/ },
  { k: 'DOC_CONF', re: /^DOCUMENTACAO CONFERIDA/ },
  { k: 'DADOS_BM', re: /^DADOS BM/ },
  { k: 'BM_ENVIADO', re: /^BM ENVIADO/ },
  { k: 'BM_APROVADO', re: /^BM APROVADO/ },
  { k: 'CAD', re: /^CAD/ },
  { k: 'ENVIO', re: /^ENVIADO CLIENTE/ },
];

const STATUS_CONTROLE: Record<string, StatusObra> = {
  ENCERRADA: 'ENCERRADA',
  PLANEJADA: 'PLANEJADA',
  'POS-OBRA ADMINISTRATIVO': 'POS_OBRA',
  'POS OBRA ADMINISTRATIVO': 'POS_OBRA',
  'EM INFRA': 'EM_INFRA',
  LIGACAO: 'LIGACAO',
  'AGUARDANDO NOTA DE INFRA': 'AGUARDANDO_NOTA',
};

const NOME_PARA_SIGLA: Record<string, string> = { RODRIGO: 'RN', 'RODRIGO NUNES': 'RN', OSAIR: 'F', 'OSAIR FERNANDO': 'F', THALES: 'T', WAGNER: 'W', 'JOSE RAFAEL': 'JR', 'JEAN FRANCISCO': 'J', JEAN: 'J' };

const statusEtapa = (v: unknown): StatusEtapa | null => {
  const s = norm(v);
  if (s.startsWith('CONCLU')) return 'CONCLUIDO';
  if (s.startsWith('EM ANDAMENTO') || s === 'ANDAMENTO') return 'ANDAMENTO';
  if (s.startsWith('PENDENTE')) return 'PENDENTE';
  if (s === 'N/A' || s === 'NA' || s.startsWith('NAO SE APLICA')) return 'NA';
  return null;
};

export interface AnaliseControle {
  linhas: number;
  casadas: number;
  etapas: EtapaObra[];
  bms: BM[];
  pendencias: Pendencia[];
}

/** Aplica o Controle de Obras às obras do cronograma (status, condomínio, técnico, etapas e BMs). Altera `obras`. */
export function aplicarControle(abas: Aba[], obras: Obra[], dias: DiaObra[], hoje: string): AnaliseControle {
  const out: AnaliseControle = { linhas: 0, casadas: 0, etapas: [], bms: [], pendencias: [] };
  const aba = abas.find((a) => a.linhas.some((r) => (r ?? []).some((v) => norm(v) === 'NOTA DE CONTROLE')));
  if (!aba) return out;
  const L = aba.linhas;
  const iCab = L.findIndex((r) => (r ?? []).some((v) => norm(v) === 'NOTA DE CONTROLE'));
  const cab = (L[iCab] ?? []).map((v) => norm(v).replace(/[?]/g, '').replace(/\s*\(.*$/, '').trim());
  const col = (re: RegExp) => cab.findIndex((c) => re.test(c));
  const cStatus = col(/^STATUS GERAL/), cEnd = col(/^ENDERECO/), cNum = col(/^NUMERO/), cCid = col(/^CIDADE/), cNc = col(/^NOTA DE CONTROLE/), cNi = col(/^NOTA DE INFRA/);
  const cCond = col(/^CONDOMINIO/), cTec = col(/^TECNICO/), cEnc = col(/^ENCARREGADO/), cObs = col(/^OBSERVA/);
  const cols = COLS_CONTROLE.map((x) => ({ ...x, c: col(x.re) }));
  cols.filter((x) => x.c < 0).forEach((x) => out.pendencias.push({ tipo: 'CONTROLE', texto: `Controle de Obras: coluna da etapa "${x.k}" não encontrada.` }));

  const rows = L.slice(iCab + 1).filter((r) => r && txt(r[cEnd]));
  const contNc = new Map<string, number>();
  rows.forEach((r) => {
    const nc = txt(r[cNc]).replace(/\.0$/, '');
    contNc.set(nc, (contNc.get(nc) ?? 0) + 1);
  });
  const porNc = new Map(obras.filter((o) => o.nc).map((o) => [o.nc, o]));
  const porEnd = new Map(obras.map((o) => [chaveEndereco(o.endereco, o.numero), o]));
  const porObraDias = new Map<string, DiaObra[]>();
  dias.forEach((x) => porObraDias.set(x.o, [...(porObraDias.get(x.o) ?? []), x]));
  const vistas = new Set<string>();

  rows.forEach((r, k) => {
    out.linhas++;
    const linha = iCab + 2 + k;
    const end = txt(r[cEnd]);
    const num = txt(r[cNum]).replace(/\.0$/, '');
    const nc = txt(r[cNc]).replace(/\.0$/, '');
    let o: Obra | undefined;
    if (nc && contNc.get(nc) === 1) o = porNc.get(nc);
    if (o && chaveEndereco(o.endereco, o.numero) !== chaveEndereco(end, num)) {
      const outra = porEnd.get(chaveEndereco(end, num));
      out.pendencias.push({
        tipo: 'CONTROLE',
        texto: outra
          ? `Controle de Obras, linha ${linha} (${end}, ${num}): a NC ${nc} é de ${o.endereco}, ${o.numero} no cronograma — vinculei pelo endereço a ${outra.endereco}, ${outra.numero}.`
          : `Controle de Obras, linha ${linha} (${end}, ${num}): a NC ${nc} é de ${o.endereco}, ${o.numero} no cronograma (endereço diferente) — vinculei pela NC.`,
        o: (outra ?? o).id,
      });
      if (outra) o = outra;
    }
    if (nc && (contNc.get(nc) ?? 0) > 1) out.pendencias.push({ tipo: 'CONTROLE', texto: `Controle de Obras, linha ${linha} (${end}, ${num}): a Nota de Controle ${nc} se repete em ${contNc.get(nc)} linhas — vinculei pelo endereço.` });
    if (!o) {
      const porEndereco = porEnd.get(chaveEndereco(end, num));
      if (porEndereco && nc && porEndereco.nc && porEndereco.nc !== nc)
        out.pendencias.push({ tipo: 'CONTROLE', texto: `Controle de Obras, linha ${linha} (${end}, ${num}): NC ${nc} no controle, mas ${porEndereco.nc} no cronograma — vinculei pelo endereço.`, o: porEndereco.id });
      o = porEndereco;
    }
    if (!o) {
      out.pendencias.push({ tipo: 'CONTROLE', texto: `Controle de Obras, linha ${linha}: ${end}, ${num} (NC ${nc || '—'}, ${txt(r[cCid])}) não está no cronograma — não importada.` });
      return;
    }
    if (vistas.has(o.id)) {
      out.pendencias.push({ tipo: 'CONTROLE', texto: `Controle de Obras, linha ${linha}: ${end}, ${num} repete uma obra já lida — ignorada.`, o: o.id });
      return;
    }
    vistas.add(o.id);
    out.casadas++;
    const st = STATUS_CONTROLE[norm(r[cStatus])];
    if (st) {
      o.status = st;
      o.statusOrigem = 'controle';
    } else if (txt(r[cStatus])) out.pendencias.push({ tipo: 'CONTROLE', texto: `Controle de Obras, linha ${linha}: status "${txt(r[cStatus])}" desconhecido.`, o: o.id });
    const cond = txt(r[cCond]);
    if (cond && norm(cond) !== 'S/ INFO') o.condominio = cond;
    o.tecnico = txt(r[cTec]);
    if (cNi >= 0 && !o.notaInfra && /\d/.test(txt(r[cNi]))) o.notaInfra = txt(r[cNi]).replace(/\.0$/, '');
    const nomeEnc = norm(r[cEnc]);
    const sigla = NOME_PARA_SIGLA[nomeEnc];
    if (nomeEnc && sigla !== o.enc) {
      out.pendencias.push({
        tipo: 'ENCARREGADO',
        texto: `${o.endereco}, ${o.numero}: cronograma diz encarregado "${o.enc || '—'}", controle diz "${txt(r[cEnc])}"${o.enc === 'R' ? ' (pista para a sigla R)' : ''}.`,
        o: o.id,
      });
    }
    const obs = txt(r[cObs]);

    const valor = (k: string) => {
      const c = cols.find((x) => x.k === k)!;
      return c.c >= 0 ? statusEtapa(r[c.c]) : null;
    };
    ETAPAS.forEach((e) => {
      let s: StatusEtapa = 'PENDENTE';
      if (e.k === 'NOTA_INFRA') s = /\d/.test(o!.notaInfra) ? 'CONCLUIDO' : 'PENDENTE';
      else if (e.k === 'INFRA_INI') {
        const v = valor('INFRA_INI');
        s = v === 'CONCLUIDO' || v === 'ANDAMENTO' ? 'CONCLUIDO' : v ?? 'PENDENTE';
      } else s = valor(e.k) ?? 'PENDENTE';
      out.etapas.push({ o: o!.id, e: e.k, s, data: null, resp: e.resp, desde: hoje });
    });
    // BM pelo controle (sem valores — os valores vêm da planilha de BMs)
    const fim = valor('INFRA_FIM') === 'CONCLUIDO';
    if (fim) {
      const dados = valor('DADOS_BM') === 'CONCLUIDO';
      const enviado = valor('BM_ENVIADO') === 'CONCLUIDO';
      const aprovado = valor('BM_APROVADO') === 'CONCLUIDO';
      out.bms.push({
        id: 'BM-' + o.id,
        o: o.id,
        competencia: '',
        etapa: aprovado ? 'APROVADO' : enviado ? 'ENVIADO' : dados ? 'DADOS' : 'INFRA_FIM',
        datas: {},
        resp: aprovado || enviado ? '' : dados ? 'Felipe Moreira' : '',
        orcado: null,
        realizado: null,
        pendente: null,
        saldo: null,
        valorAtualizado: null,
        valorPago: null,
        aCobrar: null,
        compensaObra: '',
        compensaValor: null,
        obs: obs && norm(obs) !== 'S/ INFO' ? obs : '',
        origem: 'controle',
        vinculo: 'auto',
        desde: hoje,
      });
    }
  });
  // obras fora do controle: etapas pelo cronograma
  obras
    .filter((o) => !vistas.has(o.id))
    .forEach((o) => out.etapas.push(...etapasPeloCronograma(o, porObraDias.get(o.id) ?? [], hoje)));
  return out;
}

// ---------------------------------------------------------------- BMS PENDENTES

const STATUS_BM: Record<string, BM['etapa']> = {
  APROVADO: 'APROVADO',
  ENVIADO: 'ENVIADO',
  'PRONTA P/ ENVIO': 'VALIDACAO',
  'PRONTA P ENVIO': 'VALIDACAO',
  'PRONTA PARA ENVIO': 'VALIDACAO',
  PRONTO: 'VALIDACAO',
  PENDENTE: 'DADOS',
  PAGO: 'PAGO',
};

const numBR = (v: unknown): number | null => {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const s = txt(v).replace(/R\$\s*/i, '').replace(/\s/g, '');
  if (!s || !/\d/.test(s)) return null;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return isFinite(n) ? n : null;
};

export interface AnaliseBMs {
  bms: BM[];
  pendencias: Pendencia[];
  porStatus: Record<string, number>;
  semVinculo: number;
  debitos: { obra: string; o: string | null; servico: string; valor: number | null; obs: string }[];
  linhasAlteradas: { obra: string; o: string | null; servico: string; orcado: number | null; realizado: number | null; ajustado: number | null; unidade: string; unitario: number | null; diferenca: number | null }[];
}

/** Lê a planilha de BMs. Casa cada BM com uma obra pelo endereço + número. */
export function analisarBMs(abas: Aba[], obras: Obra[], hoje: string): AnaliseBMs {
  const out: AnaliseBMs = { bms: [], pendencias: [], porStatus: {}, semVinculo: 0, debitos: [], linhasAlteradas: [] };
  const porEnd = new Map(obras.map((o) => [chaveEndereco(o.endereco, o.numero), o]));
  const casar = (endereco: string, numero: unknown) => {
    let e = endereco, n = numero;
    if (!txt(n)) {
      // "R TAL, 123" ou "R TAL 123" numa coluna só
      const m = /^(.*?)[,\s]+(\d+)\s*$/.exec(endereco);
      if (m) [e, n] = [m[1], m[2]];
    }
    return porEnd.get(chaveEndereco(e, n)) ?? null;
  };
  const acharCab = (a: Aba, obrig: RegExp) => {
    const i = a.linhas.findIndex((r) => (r ?? []).some((v) => obrig.test(norm(v))));
    return { i, cab: (a.linhas[i] ?? []).map((v) => norm(v)) };
  };
  const col = (cab: string[], ...res: RegExp[]) => {
    for (const re of res) {
      const i = cab.findIndex((c) => re.test(c));
      if (i >= 0) return i;
    }
    return -1;
  };

  const med = abas.find((a) => /MEDI/.test(norm(a.nome)));
  if (!med) out.pendencias.push({ tipo: 'CAMPO', texto: 'Planilha de BMs: aba "Medições" não encontrada.' });
  else {
    const { i, cab } = acharCab(med, /^ENDERECO|^OBRA$/);
    const c = {
      end: col(cab, /^ENDERECO/, /^OBRA$/),
      num: col(cab, /^N(UMERO|°|º|O)\.?$/),
      mes: col(cab, /^MES/, /^COMPET/),
      status: col(cab, /^STATUS/),
      orcado: col(cab, /^ORCADO/),
      realizado: col(cab, /^REALIZADO/),
      pendente: col(cab, /^PENDENTE/),
      saldo: col(cab, /^SALDO/),
      atualizado: col(cab, /^VALOR ATUALIZADO/),
      pago: col(cab, /SENDO PAGO|^VALOR PAGO/),
      obs: col(cab, /^OBSERVA/, /^OBS/),
    };
    med.linhas.slice(i + 1).forEach((r, k) => {
      if (!r || !txt(r[c.end])) return;
      const endereco = txt(r[c.end]);
      const st = STATUS_BM[norm(r[c.status])];
      if (!st) out.pendencias.push({ tipo: 'CAMPO', texto: `Medições, linha ${i + 2 + k} (${endereco}): status "${txt(r[c.status])}" não mapeado.` });
      const o = casar(endereco, c.num >= 0 ? r[c.num] : '');
      const etapa = st ?? 'DADOS';
      out.porStatus[etapa] = (out.porStatus[etapa] ?? 0) + 1;
      if (!o) out.semVinculo++;
      const mes = dataCelula(r[c.mes]);
      out.bms.push({
        id: `BMP-${k + 1}`,
        o: o?.id ?? '',
        competencia: mes ? mes.slice(0, 7) : txt(r[c.mes]),
        etapa,
        datas: {},
        resp: etapa === 'VALIDACAO' ? 'Wagner Andrade' : etapa === 'DADOS' ? 'Felipe Moreira' : '',
        orcado: numBR(r[c.orcado]),
        realizado: numBR(r[c.realizado]),
        pendente: numBR(r[c.pendente]),
        saldo: numBR(r[c.saldo]),
        valorAtualizado: numBR(r[c.atualizado]),
        valorPago: numBR(r[c.pago]),
        aCobrar: null,
        compensaObra: '',
        compensaValor: null,
        obs: txt(r[c.obs]),
        origem: 'planilha',
        enderecoOrigem: endereco + (c.num >= 0 && txt(r[c.num]) ? ', ' + txt(r[c.num]) : ''),
        vinculo: o ? 'auto' : 'pendente',
        desde: hoje,
      });
    });
  }
  const deb = abas.find((a) => /DEBITO/.test(norm(a.nome)));
  if (deb) {
    const { i, cab } = acharCab(deb, /^OBRA|^ENDERECO/);
    const c = { obra: col(cab, /^OBRA/, /^ENDERECO/), serv: col(cab, /^SERVICO/), valor: col(cab, /^VALOR/, /^TOTAL/), obs: col(cab, /^OBSERVA/, /^OBS/) };
    deb.linhas.slice(i + 1).forEach((r) => {
      if (!r || !txt(r[c.obra])) return;
      const obra = txt(r[c.obra]);
      out.debitos.push({ obra, o: casar(obra, '')?.id ?? null, servico: txt(r[c.serv]), valor: numBR(r[c.valor]), obs: txt(r[c.obs]) });
    });
  }
  const alt = abas.find((a) => /ALTERAD/.test(norm(a.nome)));
  if (alt) {
    const { i, cab } = acharCab(alt, /^OBRA|^ENDERECO/);
    const c = { obra: col(cab, /^OBRA/, /^ENDERECO/), serv: col(cab, /^SERVICO/, /^ITEM/), orc: col(cab, /^ORCADO/), real: col(cab, /^REALIZADO/), aj: col(cab, /^AJUSTADO/), un: col(cab, /^UNIDADE/, /^UN\.?$/), vu: col(cab, /UNITARIO/), dif: col(cab, /^DIFERENCA/) };
    alt.linhas.slice(i + 1).forEach((r) => {
      if (!r || !txt(r[c.obra])) return;
      const obra = txt(r[c.obra]);
      out.linhasAlteradas.push({ obra, o: casar(obra, '')?.id ?? null, servico: txt(r[c.serv]), orcado: numBR(r[c.orc]), realizado: numBR(r[c.real]), ajustado: numBR(r[c.aj]), unidade: txt(r[c.un]), unitario: numBR(r[c.vu]), diferenca: numBR(r[c.dif]) });
    });
  }
  // a cobrar: soma dos débitos por obra
  out.debitos.forEach((d) => {
    const bm = d.o ? out.bms.find((b) => b.o === d.o) : null;
    if (bm && d.valor) bm.aCobrar = (bm.aCobrar ?? 0) + d.valor;
  });
  return out;
}
