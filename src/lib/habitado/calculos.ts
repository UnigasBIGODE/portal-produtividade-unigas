/** Cálculos do Habitado: dias parados, prazos de BM (5º dia útil), avanço, ligações e alertas. */
import { diasEntre, somarDias } from '@/lib/datas';
import type { Avanco, BM, DiaObra, EtapaKey, EtapaObra, GrupoAvanco, HabConfig, HabDados, LancLigacao, MetaMes, Obra, Regiao } from './tipos';
import { ETAPAS, ETAPAS_BM, ROTULO_STATUS } from './tipos';
import { ehNumero } from './importar';

// ---------------------------------------------------------------- dias úteis

/** Feriados nacionais (fixos + móveis) de 2025 a 2028. */
const FERIADOS = new Set([
  ...[2025, 2026, 2027, 2028].flatMap((a) => ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((d) => `${a}-${d}`)),
  // Carnaval (seg/ter), Sexta-feira Santa, Corpus Christi
  '2025-03-03', '2025-03-04', '2025-04-18', '2025-06-19',
  '2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04',
  '2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27',
  '2028-02-28', '2028-02-29', '2028-04-14', '2028-06-15',
]);
const diaSemana = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
export const ehDiaUtil = (iso: string) => diaSemana(iso) !== 0 && diaSemana(iso) !== 6 && !FERIADOS.has(iso);

/** 5º dia útil do mês seguinte à competência (AAAA-MM). */
export function prazoBM(competencia: string): string | null {
  if (!/^\d{4}-\d{2}$/.test(competencia)) return null;
  let [a, m] = competencia.split('-').map(Number);
  m++;
  if (m > 12) {
    m = 1;
    a++;
  }
  let d = `${a}-${String(m).padStart(2, '0')}-01`;
  let n = 0;
  for (;;) {
    if (ehDiaUtil(d)) n++;
    if (n === 5) return d;
    d = somarDias(d, 1);
  }
}

export const segundaDaSemana = (iso: string) => somarDias(iso, -((diaSemana(iso) + 6) % 7));

// ---------------------------------------------------------------- cores por dias parados

export type Cor = 'verde' | 'amarelo' | 'vermelho';
export const corDias = (dias: number, c: HabConfig): Cor => (dias >= c.vermelho ? 'vermelho' : dias >= c.amarelo ? 'amarelo' : 'verde');
export const TOM_COR: Record<Cor, 'success' | 'warning' | 'danger'> = { verde: 'success', amarelo: 'warning', vermelho: 'danger' };

// ---------------------------------------------------------------- índices

export interface Indices {
  obra: Map<string, Obra>;
  etapas: Map<string, Map<EtapaKey, EtapaObra>>;
  dias: Map<string, DiaObra[]>;
  avancos: Map<string, Avanco[]>;
  bms: Map<string, BM[]>;
  ligacoes: Map<string, LancLigacao[]>;
}

export function indexar(d: HabDados): Indices {
  const add = <T,>(m: Map<string, T[]>, k: string, v: T) => m.set(k, [...(m.get(k) ?? []), v]);
  const ix: Indices = { obra: new Map(d.obras.map((o) => [o.id, o])), etapas: new Map(), dias: new Map(), avancos: new Map(), bms: new Map(), ligacoes: new Map() };
  d.etapas.forEach((e) => {
    if (!ix.etapas.has(e.o)) ix.etapas.set(e.o, new Map());
    ix.etapas.get(e.o)!.set(e.e, e);
  });
  d.dias.forEach((x) => add(ix.dias, x.o, x));
  d.avancos.forEach((x) => add(ix.avancos, x.o, x));
  d.bms.forEach((x) => add(ix.bms, x.o, x));
  d.ligacoes.forEach((x) => add(ix.ligacoes, x.o, x));
  ix.avancos.forEach((l) => l.sort((a, b) => b.em.localeCompare(a.em)));
  return ix;
}

// ---------------------------------------------------------------- etapa atual

export interface EtapaAtual {
  etapa: (typeof ETAPAS)[number] | null;
  reg: EtapaObra | null;
  dias: number;
  cor: Cor;
  concluidas: number;
}

export function etapaAtual(o: Obra, ix: Indices, c: HabConfig, hoje: string): EtapaAtual {
  const m = ix.etapas.get(o.id);
  let concluidas = 0;
  let atual: EtapaAtual | null = null;
  for (const e of ETAPAS) {
    const r = m?.get(e.k) ?? null;
    if (r && (r.s === 'CONCLUIDO' || r.s === 'NA')) {
      concluidas++;
      continue;
    }
    if (!atual) {
      const dias = Math.max(0, diasEntre(r?.desde ?? hoje, hoje));
      atual = { etapa: e, reg: r, dias, cor: corDias(dias, c), concluidas: 0 };
    }
  }
  return atual ? { ...atual, concluidas } : { etapa: null, reg: null, dias: 0, cor: 'verde', concluidas };
}

// ---------------------------------------------------------------- BMs

export const ordemBM = (k: string) => ETAPAS_BM.findIndex((e) => e.k === k);

/** Competência do BM: a informada ou o mês em que a infra foi finalizada. */
export function competenciaBM(b: BM, ix: Indices): string {
  if (/^\d{4}-\d{2}$/.test(b.competencia)) return b.competencia;
  const fim = b.datas?.INFRA_FIM ?? ix.etapas.get(b.o)?.get('INFRA_FIM')?.data ?? null;
  return fim ? fim.slice(0, 7) : '';
}

export interface SituacaoBM {
  competencia: string;
  prazo: string | null;
  foraPrazo: boolean;
  enviadoNoPrazo: boolean | null;
  cobrar: boolean;
  diasParado: number;
  diasEnviado: number | null;
}

export function situacaoBM(b: BM, ix: Indices, hoje: string): SituacaoBM {
  const competencia = competenciaBM(b, ix);
  const prazo = prazoBM(competencia);
  const o = ordemBM(b.etapa);
  const enviado = o >= ordemBM('ENVIADO');
  const dataEnvio = b.datas?.ENVIADO ?? null;
  const diasEnviado = b.etapa === 'ENVIADO' ? diasEntre(dataEnvio ?? b.desde, hoje) : null;
  return {
    competencia,
    prazo,
    foraPrazo: !!prazo && !enviado && hoje > prazo,
    enviadoNoPrazo: enviado && prazo && dataEnvio ? dataEnvio <= prazo : null,
    cobrar: diasEnviado !== null && diasEnviado > 15,
    diasParado: Math.max(0, diasEntre(b.desde, hoje)),
    diasEnviado,
  };
}

// ---------------------------------------------------------------- avanço

export const GRUPOS_INFRA: GrupoAvanco[] = ['TUB', 'ABR', 'ADQ'];

/** Último percentual lançado por grupo (lançamentos devolvidos não contam). */
export function avancoPorGrupo(o: Obra, ix: Indices): Partial<Record<GrupoAvanco, { pct: number; em: string; situacao: Avanco['situacao'] }>> {
  const out: Partial<Record<GrupoAvanco, { pct: number; em: string; situacao: Avanco['situacao'] }>> = {};
  (ix.avancos.get(o.id) ?? []).forEach((a) => {
    if (a.situacao === 'DEVOLVIDO') return;
    (Object.keys(a.grupos) as GrupoAvanco[]).forEach((g) => {
      if (!out[g]) out[g] = { pct: a.grupos[g]!, em: a.em, situacao: a.situacao };
    });
  });
  return out;
}

/** Avanço total na v1 = média dos 4 grupos (grupo sem lançamento conta 0). */
export function avancoTotal(o: Obra, ix: Indices): number | null {
  const g = avancoPorGrupo(o, ix);
  if (!Object.keys(g).length) return null;
  const vals = (['TUB', 'ABR', 'ADQ', 'LIG'] as GrupoAvanco[]).map((k) => g[k]?.pct ?? 0);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

/** Obra em andamento sem lançamento de avanço desde a segunda-feira. */
export function semLancamentoNaSemana(o: Obra, ix: Indices, hoje: string): boolean {
  if (o.status !== 'EM_INFRA') return false;
  const seg = segundaDaSemana(hoje);
  return !(ix.avancos.get(o.id) ?? []).some((a) => a.em.slice(0, 10) >= seg);
}
/** Passou de sexta 12h (prazo do lançamento semanal)? */
export function passouPrazoSemanal(agora: Date): boolean {
  const d = agora.getDay();
  return d === 6 || d === 0 || (d === 5 && agora.getHours() >= 12);
}

// ---------------------------------------------------------------- ligações

export interface LigacaoMes {
  mes: string; // AAAA-MM
  rotulo: string;
  bp: number | null;
  meta: number | null;
  /** Número ao lado do BP no cronograma: soma (fórmula) das ligações PROGRAMADAS no mês. */
  progCrono: number | null;
  /** Soma das células numéricas do mês (sem as com apóstrofo), respeitando os filtros. */
  programado: number;
  /** Ligações realizadas lançadas no portal. */
  lancado: number;
  rotuloMeta: string;
}

/** "BP" ou "EST (estimativa)". */
export const nomeMeta = (r: string) => (r === 'EST' ? 'EST (estimativa)' : 'BP');

const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function ligacoesPorMes(metas: MetaMes[], dias: DiaObra[], ligacoes: LancLigacao[], obras: Map<string, Obra>, regioes: Regiao[], ano: number): LigacaoMes[] {
  return Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, '0')}`;
    const ms = metas.filter((m) => m.ano === ano && m.mes === i + 1 && regioes.includes(m.regiao));
    const soma = (f: (m: MetaMes) => number | null) => (ms.some((m) => f(m) !== null) ? ms.reduce((a, m) => a + (f(m) ?? 0), 0) : null);
    const bp = soma((m) => m.bp);
    const programado = dias.filter((d) => d.d.startsWith(mes) && ehNumero(d.c) && regioes.includes(obras.get(d.o)?.regiao ?? 'INTERIOR')).reduce((a, d) => a + Number(d.c), 0);
    const lancado = ligacoes.filter((l) => l.d.startsWith(mes) && regioes.includes(obras.get(l.o)?.regiao ?? 'INTERIOR')).reduce((a, l) => a + l.realizado, 0);
    return { mes, rotulo: `${MES_CURTO[i]}/${String(ano).slice(2)}`, bp, meta: bp !== null ? Math.round(bp * 1.15) : null, progCrono: soma((m) => m.realizado), programado, lancado, rotuloMeta: ms.find((m) => m.rotulo)?.rotulo ?? 'BP' };
  });
}

// ---------------------------------------------------------------- precisam de atenção

export interface ItemAtencao {
  tipo: 'ETAPA' | 'BM' | 'LANCAMENTO' | 'COBRANCA';
  o: string;
  titulo: string;
  detalhe: string;
  dias: number;
  cor: Cor;
  resp: string;
}

export function precisamAtencao(obras: Obra[], bms: BM[], ix: Indices, c: HabConfig, hoje: string, agora: Date): ItemAtencao[] {
  const out: ItemAtencao[] = [];
  obras.forEach((o) => {
    if (o.status === 'ENCERRADA') return;
    const ea = etapaAtual(o, ix, c, hoje);
    if (ea.etapa && ea.cor !== 'verde')
      out.push({ tipo: 'ETAPA', o: o.id, titulo: ea.etapa.r, detalhe: `${ROTULO_STATUS[o.status]} · etapa ${ea.concluidas + 1} de ${ETAPAS.length}`, dias: ea.dias, cor: ea.cor, resp: ea.reg?.resp || ea.etapa.resp || '—' });
    if (semLancamentoNaSemana(o, ix, hoje)) {
      const dias = diasEntre(segundaDaSemana(hoje), hoje);
      out.push({ tipo: 'LANCAMENTO', o: o.id, titulo: 'Sem lançamento de avanço na semana', detalhe: passouPrazoSemanal(agora) ? 'Prazo de sexta 12h vencido' : 'Prazo: sexta até 12h', dias, cor: passouPrazoSemanal(agora) ? 'vermelho' : 'amarelo', resp: o.enc || '—' });
    }
  });
  bms.forEach((b) => {
    if (!b.o || b.etapa === 'PAGO' || b.etapa === 'APROVADO') return;
    const s = situacaoBM(b, ix, hoje);
    const nome = ETAPAS_BM.find((e) => e.k === b.etapa)?.r ?? b.etapa;
    if (s.foraPrazo) out.push({ tipo: 'BM', o: b.o, titulo: `BM fora do prazo (5º dia útil: ${s.prazo!.slice(8, 10)}/${s.prazo!.slice(5, 7)})`, detalhe: `Parado em "${nome}"`, dias: s.diasParado, cor: 'vermelho', resp: b.resp || '—' });
    else if (s.cobrar) out.push({ tipo: 'COBRANCA', o: b.o, titulo: 'BM enviado e não aprovado há mais de 15 dias', detalhe: 'Cobrar aprovação da Comgás', dias: s.diasEnviado ?? 0, cor: 'vermelho', resp: b.resp || '—' });
    else {
      const cor = corDias(s.diasParado, c);
      if (cor !== 'verde') out.push({ tipo: 'BM', o: b.o, titulo: `BM parado em "${nome}"`, detalhe: s.competencia ? `Competência ${s.competencia.slice(5)}/${s.competencia.slice(0, 4)}` : 'Sem competência', dias: s.diasParado, cor, resp: b.resp || '—' });
    }
  });
  return out.sort((a, b) => (a.cor === b.cor ? b.dias - a.dias : a.cor === 'vermelho' ? -1 : b.cor === 'vermelho' ? 1 : a.cor === 'amarelo' ? -1 : 1));
}

export const nomeObra = (o?: Obra | null) => (o ? `${o.endereco}, ${o.numero}` : '—');
