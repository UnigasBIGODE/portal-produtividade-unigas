/** Regras do Comércio: tradução da situação Comgás, estado das 14 etapas e dias parada. */
import { corDias, type Cor } from '@/lib/habitado/calculos';
import type { HabConfig } from '@/lib/habitado/tipos';
import { ETAPAS_COM, ETAPAS_COMGAS, PORTAL_VAZIO, type CodigoCom, type ComDados, type EtapaCom, type ObraCom, type PortalCom, type RegEtapaCom, type StatusEtapaCom, type TipoCom } from './tipos';

/** "03.01.01 - Ramal já construído" → "03.01.01". */
export const codigoDaSituacao = (s: string) => /^\s*(\d{2}(?:\.\d{2})*)/.exec(s)?.[1] ?? '';

/** Código exato; senão o grupo mais específico (03.01.02 → 03.01 → 03). */
export function traduzir(cod: string, tabela: Map<string, CodigoCom>): CodigoCom | null {
  let c = cod;
  while (c) {
    const t = tabela.get(c);
    if (t) return t;
    const i = c.lastIndexOf('.');
    c = i > 0 ? c.slice(0, i) : '';
  }
  return null;
}

/** INFORMADA = a Carteira diz que foi executada, mas ninguém confirmou no portal. DESCONHECIDA = a Carteira não permite saber. */
export type EstadoEtapa = StatusEtapaCom | 'INFORMADA' | 'DESCONHECIDA';
export interface CelulaEtapa {
  s: EstadoEtapa;
  data: string | null;
  reg?: RegEtapaCom;
}
export interface ObraCalc {
  o: ObraCom;
  p: PortalCom;
  tipo: TipoCom;
  trad: CodigoCom | null;
  /** Ligação concluída segundo a Carteira. */
  ligada: boolean;
  /** Em tratativa comercial/técnica (fora do fluxo normal). */
  fora: boolean;
  etapas: Record<EtapaCom, CelulaEtapa>;
  atual: EtapaCom | null;
  rotuloAtual: string;
  dias: number;
  /** A contagem começou na 1ª importação: a obra pode estar parada há mais tempo. */
  desdeImportacao: boolean;
  cor: Cor;
}

const difDias = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5));
const FEITA = new Set<EstadoEtapa>(['CONCLUIDO', 'NA', 'INFORMADA']);
const POS_LIGACAO: EtapaCom[] = ['CONVERSAO', 'MED_ENVIADA', 'APROVADA', 'PAGA'];
const POS_RAMAL: EtapaCom[] = ['ABRIGO', 'INTERNA', 'INTERLIGACAO', 'TESTE'];

export function calcularObra(o: ObraCom, p: PortalCom | undefined, regs: Map<EtapaCom, RegEtapaCom> | undefined, tabela: Map<string, CodigoCom>, config: HabConfig, hoje: string): ObraCalc {
  const trad = traduzir(o.sitCod, tabela);
  const fora = trad?.etapa === 'FORA';
  const etapas = {} as Record<EtapaCom, CelulaEtapa>;
  // lado Comgás: tudo antes da etapa atual está feito
  const iAtual = trad && !fora ? ETAPAS_COMGAS.findIndex((e) => e.k === trad.etapa) : -1;
  ETAPAS_COMGAS.forEach((e, i) => {
    let s: EstadoEtapa = iAtual < 0 ? 'DESCONHECIDA' : i < iAtual ? 'CONCLUIDO' : i === iAtual ? trad!.s : 'PENDENTE';
    if (e.k === 'CONTRATO' && s === 'DESCONHECIDA') s = 'CONCLUIDO'; // está na Carteira = contrato internalizado
    etapas[e.k] = { s, data: e.k === 'CONTRATO' ? o.assinatura : null };
  });
  // lado Unigás: só o que foi lançado no portal
  ETAPAS_COM.filter((e) => e.lado === 'UNIGAS').forEach((e) => {
    const reg = regs?.get(e.k);
    etapas[e.k] = { s: reg?.s ?? 'PENDENTE', data: reg?.data ?? null, reg };
  });
  if (!etapas.INTERNA.reg && (o.execInfra || o.sitInfra.toUpperCase() === 'EXECUTADO')) etapas.INTERNA = { s: 'INFORMADA', data: o.execInfra };

  const ligada = etapas.LIGACAO.s === 'CONCLUIDO';
  let atual: EtapaCom | null = null;
  if (ligada) atual = POS_LIGACAO.find((k) => !FEITA.has(etapas[k].s)) ?? null;
  else if (iAtual >= 0) {
    const pend = ETAPAS_COMGAS.find((e) => !FEITA.has(etapas[e.k].s))!.k;
    // com o ramal pronto, quem segura é a Unigás (a interligação só conta se foi aberta no portal)
    const unigas = pend === 'LIGACAO' && etapas.LIGACAO.s === 'PENDENTE' ? POS_RAMAL.find((k) => !FEITA.has(etapas[k].s) && (k !== 'INTERLIGACAO' || !!etapas[k].reg)) : undefined;
    atual = unigas ?? pend;
  }
  // início da espera: mudança da situação ou o último lançamento da Unigás, o que for mais recente
  let ini = o.sitDesde ?? hoje;
  const naUnigas = !!atual && ETAPAS_COM.find((e) => e.k === atual)!.lado === 'UNIGAS';
  let desdeImportacao = !!o.sitDesde && o.sitDesde === o.primeira;
  if (naUnigas) regs?.forEach((r) => {
    if (r.desde && r.s !== 'PENDENTE' && r.desde > ini) { ini = r.desde; desdeImportacao = false; }
  });
  const dias = difDias(ini, hoje);
  return {
    o,
    p: p ?? PORTAL_VAZIO(o.id),
    tipo: p?.tipo || o.tipo,
    trad,
    ligada,
    fora,
    etapas,
    atual,
    rotuloAtual: fora ? trad!.descricao || 'Em tratativa' : atual ? ETAPAS_COM.find((e) => e.k === atual)!.falta : trad ? 'Todas concluídas' : 'Código a confirmar',
    dias,
    desdeImportacao,
    cor: corDias(dias, config),
  };
}

export function calcularTudo(d: ComDados, hoje: string): ObraCalc[] {
  const tabela = new Map(d.codigos.map((c) => [c.cod, c]));
  const portal = new Map(d.portal.map((p) => [p.o, p]));
  const regs = new Map<string, Map<EtapaCom, RegEtapaCom>>();
  d.etapas.forEach((e) => (regs.get(e.o) ?? regs.set(e.o, new Map()).get(e.o)!).set(e.e, e));
  return d.obras.map((o) => calcularObra(o, portal.get(o.id), regs.get(o.id), tabela, d.config, hoje));
}

/** Tira CPF e raiz do CNPJ de dentro do nome (mesma regra do servidor; usada no "Ver como"). */
export const nomeSemDocumento = (s: string) => s.replace(/\d[\d .\-/]{4,}\d/g, (m) => (m.replace(/\D/g, '').length >= 6 ? ' ' : m)).replace(/\s+/g, ' ').trim();
export const enderecoCom = (o: Pick<ObraCom, 'endereco' | 'numero'>) => [o.endereco, o.numero].filter(Boolean).join(', ') || '—';
