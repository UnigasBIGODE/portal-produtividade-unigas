/**
 * Lê os arquivos da medição e reconhece cada aba pelo NOME das colunas:
 *  programação (4X1 e TER), planilhas de medição, extrações do SAP e do GESC e o controle de Lecom.
 * O cruzamento é feito pela nota, sem depender das fórmulas das planilhas.
 */
import { norm } from '@/lib/habitado/importar';
import { lerData } from '@/lib/datas';
import { lerNumeroBR } from '@/lib/utils';
import { NOTA_VAZIA, type ItemCas, type LecomCas, type NotaCas, type PendenciaCas, type Regiao, type Servico } from './tipos';

export type TipoAba = 'PROGRAMACAO' | 'MEDICAO' | 'SAP' | 'GESC' | 'LECOM';
export const ROTULO_ABA_CAS: Record<TipoAba, string> = { PROGRAMACAO: 'Programação', MEDICAO: 'Medição', SAP: 'SAP', GESC: 'GESC', LECOM: 'Controle de Lecom' };
export interface AbaCas {
  arquivo: string;
  aba: string;
  tipo: TipoAba;
  resumo: string;
  /** Preenchido quando a aba não é usada. */
  ignorada?: string;
}
export interface LoteCas { mes: string; reg: Regiao; serv: Servico; itens: Omit<ItemCas, 'mes' | 'reg' | 'serv'>[] }
export interface LeituraCas {
  abas: AbaCas[];
  notas: Map<string, NotaCas>;
  lotes: LoteCas[];
  lecoms: LecomCas[];
  pendencias: PendenciaCas[];
  fontes: string[];
  erros: { arquivo: string; erro: string }[];
  /** Notas com serviço na programação ou na medição (SAP e GESC sozinhos só completam). */
  comServico: Set<string>;
}

const txt = (v: unknown) => {
  const s = String(v ?? '').replace(/[\s\u00a0]+/g, ' ').trim();
  return /^(-|—|#.*)$/.test(s) ? '' : s;
};
const notaDe = (v: unknown) => { const s = txt(v).replace(/\.0$/, ''); return /^\d{10}$/.test(s) ? s : ''; };
/** ID do SAP tem 10 dígitos; o GESC vem sem os zeros da frente. "0000000000" = ainda não tem. */
export const idDe = (v: unknown) => { const s = txt(v).replace(/\.0$/, ''); return /^\d+$/.test(s) && /[1-9]/.test(s) ? s.padStart(10, '0') : ''; };
const lecomDe = (v: unknown) => /(\d{6,8})/.exec(txt(v))?.[1] ?? '';
const num = (v: unknown) => (txt(v) === '' ? null : lerNumeroBR(v));
const regiaoDoTexto = (s: string): Regiao | '' => (/VALE/.test(norm(s)) ? 'VALE' : /INTER/.test(norm(s)) ? 'INTERIOR' : '');
const regiaoDoContrato = (s: string): Regiao | '' => (/6410\b/.test(s) ? 'VALE' : /6408\b/.test(s) ? 'INTERIOR' : '');
function moda<T extends string>(l: T[]): T | '' {
  const c = new Map<T, number>();
  l.forEach((x) => x && c.set(x, (c.get(x) ?? 0) + 1));
  return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}
const br = (d: string) => d.split('-').reverse().join('/');

type Cab = { i: number; h: string[]; tem: (...n: string[]) => boolean; col: (n: string) => number };
function cabecalho(linhas: unknown[][]): Cab | null {
  for (let i = 0; i < Math.min(linhas.length, 8); i++) {
    const h = linhas[i].map((c) => norm(txt(c)));
    if (!h.some((c) => ['NOTA', 'NOTA VR', 'NUMERO_NOTA', 'LECOM'].includes(c))) continue;
    return { i, h, tem: (...n) => n.every((x) => h.includes(x)), col: (n) => h.indexOf(n) };
  }
  return null;
}

/** Junta duas informações da mesma nota: vazio nunca apaga; no SAP e no GESC vale a mais recente. */
export function juntar(a: NotaCas, b: Partial<NotaCas>) {
  (['reg', 'endereco', 'cidade', 'segmento', 'pacote', 'lado', 'ramal', 'interna', 'ligacao', 'idPlan'] as const).forEach((k) => { if (b[k]) (a as unknown as Record<string, unknown>)[k] = b[k]; });
  if (b.sap && (b.sapRef ?? '') > a.sapRef) { a.sap = b.sap; a.sapRef = b.sapRef ?? ''; if (b.id) a.id = b.id; } else if (b.id && !a.id) a.id = b.id;
  if (b.gStatus && (b.gRef ?? '') > a.gRef) {
    const antes = a.gId;
    Object.assign(a, { gId: b.gId || antes, gStatus: b.gStatus, gTipo: b.gTipo ?? '', gPressao: b.gPressao ?? '', gDiam: b.gDiam ?? '', gRef: b.gRef ?? '' });
  }
}

export async function lerArquivosCasas(files: File[], desde: string, hoje: string): Promise<LeituraCas> {
  const XLSX = await import('xlsx');
  const r: LeituraCas = { abas: [], notas: new Map(), lotes: [], lecoms: [], pendencias: [], fontes: [], erros: [], comServico: new Set() };
  const porNota = (n: string) => r.notas.get(n) ?? r.notas.set(n, NOTA_VAZIA(n)).get(n)!;
  // programação por último: é a fonte das datas de execução
  const lidas: { arquivo: string; aba: string; c: Cab; linhas: unknown[][]; tipo: TipoAba; irmas: string[] }[] = [];
  for (const f of files) {
    try {
      const buf = await f.arrayBuffer();
      const csv = /\.(csv|txt)$/i.test(f.name);
      const wb = csv
        ? XLSX.read(new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, ''), { type: 'string', raw: true, FS: ';' })
        : XLSX.read(buf, { type: 'array', cellDates: false });
      let achou = 0;
      wb.SheetNames.forEach((aba) => {
        const linhas = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba], { header: 1, raw: true, defval: '' });
        const c = cabecalho(linhas);
        if (!c) return;
        const tipo: TipoAba | null = c.tem('NUMERO_NOTA', 'PRESSAO_GERAL') ? 'GESC'
          : c.tem('ETAPA LECOM', 'STATUS') ? 'LECOM'
          : c.tem('NOTA', 'DATA DE EXECUCAO', 'LECOM') ? 'MEDICAO'
          : c.tem('NOTA', 'STATUS USUARIO') ? 'SAP'
          : c.tem('NOTA VR', 'STATUS RAMAL', 'STATUS LIGACAO') || c.tem('NOTA', 'STATUS RAMAL', 'RECURSO RAMAL') ? 'PROGRAMACAO' : null;
        if (!tipo) return;
        achou++;
        lidas.push({ arquivo: f.name, aba, c, linhas: linhas.slice(c.i + 1), tipo, irmas: wb.SheetNames.map((n) => norm(n)) });
      });
      if (!achou) r.erros.push({ arquivo: f.name, erro: 'Não reconheci este arquivo. Ele precisa ter as colunas de uma programação, planilha de medição, extração do SAP (Nota, Status usuário e ID de Ramal), do GESC ou do controle de Lecom.' });
    } catch (e) {
      r.erros.push({ arquivo: f.name, erro: `Não consegui abrir o arquivo (${e instanceof Error ? e.message : 'erro'}).` });
    }
  }
  const mesDoArquivo = new Map<string, string>();
  const pend = (fonte: string, tipo: string, texto: string, detalhe = '', nota = '') => r.pendencias.push({ fonte, tipo, texto, detalhe, nota });

  // 1) medição (define também o mês de cada arquivo, usado como data do SAP que vem dentro dele)
  lidas.filter((x) => x.tipo === 'MEDICAO').forEach((x) => {
    const { c } = x;
    const col = (n: string) => c.col(n);
    const serv: Servico = c.tem('SEGMENTO') || /RAMAL/.test(norm(x.aba)) ? 'RAMAL' : 'INTERNA';
    const linhas = x.linhas.map((l, i) => ({ l, n: notaDe(l[col('NOTA')]), linha: c.i + i + 2 })).filter((y) => y.n);
    const datas = linhas.map((y) => lerData(y.l[col('DATA DE EXECUCAO')]));
    const mes = moda(datas.map((d) => (d ?? '').slice(0, 7)));
    const reg = moda(linhas.map((y) => regiaoDoContrato(txt(y.l[col('CONTRATO')])))) || regiaoDoTexto(x.arquivo);
    const info: AbaCas = { arquivo: x.arquivo, aba: x.aba, tipo: x.tipo, resumo: '' };
    r.abas.push(info);
    if (serv === 'INTERNA' && !linhas.some((y) => txt(y.l[col('CODIGO DO SERVICO')]))) { info.ignorada = 'Sem serviço nem valor: é uma cópia para conferência.'; return; }
    if (!linhas.length || !mes || !reg) { info.ignorada = 'Não achei as notas, o mês ou a região.'; return; }
    mesDoArquivo.set(x.arquivo, mes);
    const fonte = `MEDICAO ${mes} ${reg} ${serv}`;
    r.fontes.push(fonte);
    const itens: LoteCas['itens'] = linhas.map((y, i) => {
      const v = (n: string) => (col(n) >= 0 ? y.l[col(n)] : '');
      const bruto = txt(v('LECOM')), lecom = lecomDe(bruto);
      const qtd = num(v('QTD')), preco = num(v('VALOR CONTRATO')), cod = txt(v('CODIGO DO SERVICO')).replace(/\.0$/, ''), descr = txt(v('DESCRICAO DE SERVICO'));
      const total = cod ? num(v('VALOR TOTAL')) : null;
      const onde = `${x.aba.trim()}, linha ${y.linha}`;
      if (bruto && !lecom) pend(fonte, 'LECOM', `Nota ${y.n}: o campo Lecom não é um número (${onde}).`, bruto, y.n);
      if (total !== null && qtd !== null && preco !== null && Math.abs(qtd * preco - total) > 0.05) pend(fonte, 'VALOR', `Nota ${y.n}: quantidade × preço não dá o valor total (${onde}).`, `${descr}: ${qtd} × ${preco} ≠ ${total}`, y.n);
      juntar(porNota(y.n), { reg, endereco: txt(v('ENDERECO')), cidade: txt(v('MUNICIPIO')), segmento: txt(v('SEGMENTO')), pacote: txt(v('PACOTE')), idPlan: serv === 'RAMAL' ? idDe(v('ID')) : '', ...(serv === 'RAMAL' ? { ramal: datas[i] } : { ligacao: datas[i] }) });
      return { nota: y.n, data: datas[i], cod, descr, qtd, preco, total, lecom, linha: y.linha };
    });
    r.lotes.push({ mes, reg, serv, itens });
    info.resumo = `${serv === 'RAMAL' ? 'Ramal' : 'Interna e Ligação'} · ${reg === 'VALE' ? 'Vale' : 'Interior'} · ${br(mes)} · ${new Set(itens.map((i) => i.nota)).size} notas`;
  });

  // 2) SAP e GESC
  lidas.filter((x) => x.tipo === 'SAP').forEach((x) => {
    const info: AbaCas = { arquivo: x.arquivo, aba: x.aba, tipo: x.tipo, resumo: '' };
    r.abas.push(info);
    if (norm(x.aba) === 'SAP INTERNA' && x.irmas.includes('SAP INTERNA-LIGACAO')) { info.ignorada = 'Cópia antiga; vale a aba SAP INTERNA-LIGAÇÃO.'; return; }
    const ref = mesDoArquivo.get(x.arquivo) ?? hoje;
    const vistas = new Set<string>();
    const { c } = x;
    x.linhas.forEach((l) => {
      const n = notaDe(l[c.col('NOTA')]), sap = txt(l[c.col('STATUS USUARIO')]);
      if (!n || !sap) return;
      vistas.add(n);
      const v = (k: string) => (c.col(k) >= 0 ? txt(l[c.col(k)]) : '');
      const a = porNota(n);
      juntar(a, { sap, sapRef: ref, id: c.col('ID DE RAMAL') >= 0 ? idDe(l[c.col('ID DE RAMAL')]) : '' });
      if (!a.endereco) a.endereco = v('RUA');
      if (!a.cidade) a.cidade = v('LOCAL');
      if (!a.reg) a.reg = regiaoDoContrato(v('CENTRO DE TRABALHO'));
    });
    info.resumo = `${vistas.size} notas · ${ref.length === 7 ? `situação de ${br(ref)}` : 'extração de hoje'}`;
  });
  lidas.filter((x) => x.tipo === 'GESC').forEach((x) => {
    const { c } = x;
    const vistas = new Set<string>();
    x.linhas.forEach((l) => {
      const v = (k: string) => (c.col(k) >= 0 ? txt(l[c.col(k)]) : '');
      const n = notaDe(v('NUMERO_NOTA'));
      if (!n || !v('STATUS')) return;
      vistas.add(n);
      const mod = l[c.col('DATA_ULTIMA_MODIFICACAO')];
      const hora = /\d{1,2}:\d{2}(:\d{2})?/.exec(txt(mod))?.[0] ?? '';
      const a = porNota(n);
      juntar(a, { gId: idDe(v('ID_GEOGAS')), gStatus: v('STATUS'), gTipo: v('TIPO_DO_RAMAL'), gPressao: v('PRESSAO_GERAL'), gDiam: v('DIAM_RAMAL'), gRef: `${lerData(mod) ?? '2000-01-01'} ${hora}`.trim() });
      if (!a.endereco) a.endereco = [v('ENDERECO_DA_NOTA'), v('N_IMOVEL_NOTA')].filter(Boolean).join(', ');
      if (!a.cidade) a.cidade = v('MUNICIPIO');
      if (!a.reg) a.reg = regiaoDoContrato(v('CENTRO_DE_TRABALHO'));
    });
    r.abas.push({ arquivo: x.arquivo, aba: x.aba, tipo: x.tipo, resumo: `${vistas.size} notas` });
  });

  // 3) controle de Lecom
  lidas.filter((x) => x.tipo === 'LECOM').forEach((x) => {
    const { c } = x;
    let n = 0;
    x.linhas.forEach((l) => {
      const v = (k: string) => (c.col(k) >= 0 ? txt(l[c.col(k)]) : '');
      const lecom = lecomDe(v('LECOM'));
      if (!lecom) return;
      n++;
      r.lecoms = r.lecoms.filter((y) => y.lecom !== lecom);
      r.lecoms.push({ lecom, abertura: lerData(l[c.col('DATA ABERTURA')]), competencia: v('COMPETENCIA'), segmento: v('SEGMENTO'), servico: v('SERVICO'), reg: regiaoDoContrato(v('CONTRATO')), etapa: v('ETAPA LECOM'), responsavel: v('RESPONSAVEL'), qtd: num(v('QUANTIDADE NOTAS')), valor: num(l[c.col('VALOR')]), vencimento: lerData(l[c.col('VENCIMENTO ETAPA')]), status: v('STATUS') });
    });
    r.abas.push({ arquivo: x.arquivo, aba: x.aba, tipo: x.tipo, resumo: `${n} Lecoms` });
  });

  // 4) programação: só serviço executado a partir da data escolhida
  lidas.filter((x) => x.tipo === 'PROGRAMACAO').forEach((x) => {
    const { c } = x;
    const reg = regiaoDoTexto(x.aba) || regiaoDoTexto(x.arquivo);
    const fonte = `PROGRAMACAO ${x.arquivo.replace(/[_\s]*\(?\d*\)?\.\w+$/, '')} ${x.aba.trim()}`;
    r.fontes.push(fonte);
    const quatro = c.tem('NOTA VR');
    const cont = { ramal: new Set<string>(), interna: new Set<string>(), ligacao: new Set<string>() };
    x.linhas.forEach((l) => {
      const v = (k: string) => (c.col(k) >= 0 ? l[c.col(k)] : '');
      const n = notaDe(v(quatro ? 'NOTA VR' : 'NOTA'));
      const agenda = lerData(v('DATA AGEND.')) ?? lerData(v('DATA.AGEND.'));
      const exec = (k: string) => /^EXEC/.test(norm(txt(v(k))));
      const feitos: Partial<NotaCas> = {};
      const olhar = (campo: 'ramal' | 'interna' | 'ligacao', st: string, datas: string[]) => {
        if (!exec(st)) return;
        const propria = datas.map((k) => lerData(v(k))).find(Boolean) ?? null;
        const d = propria ?? (campo === 'ramal' ? agenda : null);
        if (!d) { if (agenda && agenda >= desde) pend(fonte, 'DATA', `Nota ${n || '(sem número)'}: ${campo === 'interna' ? 'interna' : 'ligação'} executada, mas sem data na programação.`, txt(v('ENDERECO')), n); return; }
        if (d < desde) return;
        if (d > hoje) { pend(fonte, 'DATA', `Nota ${n || '(sem número)'}: executada em ${br(d)}, uma data que ainda não chegou.`, txt(v('ENDERECO')), n); return; }
        if (!n) { pend(fonte, 'NOTA', `Serviço executado em ${br(d)} sem número de nota válido.`, `${txt(v('ENDERECO'))} · ${txt(v(quatro ? 'NOTA VR' : 'NOTA')) || 'nota em branco'}`); return; }
        feitos[campo] = d;
        cont[campo].add(n);
      };
      olhar('ramal', 'STATUS RAMAL', ['DATA RAM.', 'DATA RAMAL']);
      if (quatro) { olhar('interna', 'STATUS INTERNA', ['DATA INT.']); olhar('ligacao', 'STATUS LIGACAO', ['DATA LIG.']); }
      if (n && Object.keys(feitos).length) juntar(porNota(n), { ...feitos, reg, endereco: txt(v('ENDERECO')), cidade: norm(txt(v('CIDADE'))), segmento: txt(v('PROJETO')) || txt(v('SEGMENTO')), pacote: txt(v('PACOTE')), lado: txt(v('LADO')) });
    });
    r.abas.push({ arquivo: x.arquivo, aba: x.aba, tipo: x.tipo, resumo: `Executados desde ${br(desde)}: ${cont.ramal.size} ramais${quatro ? `, ${cont.interna.size} internas, ${cont.ligacao.size} ligações` : ''}` });
  });

  r.lotes.forEach((l) => l.itens.forEach((i) => r.comServico.add(i.nota)));
  r.notas.forEach((n) => { if (n.ramal || n.interna || n.ligacao) r.comServico.add(n.nota); });
  const vistosTexto = new Set<string>();
  r.pendencias = r.pendencias.filter((p) => !vistosTexto.has(p.texto) && vistosTexto.add(p.texto));
  r.fontes = [...new Set(r.fontes)];
  return r;
}

/** Notas a gravar: as que têm serviço no arquivo ou já existem no portal (SAP/GESC completam as existentes). */
export function notasParaGravar(l: LeituraCas, jaExistem: Set<string>) {
  return [...l.notas.values()].filter((n) => l.comServico.has(n.nota) || jaExistem.has(n.nota));
}
