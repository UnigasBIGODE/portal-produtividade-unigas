/** Cálculo da comparação antes × depois do MOPS. */
import type { Nota, Placa, Gasista } from './types';

export type LinhaBruta = [string, string, string, string, string, number, number, number];
export interface Periodo { de: string; ate: string }
/** servF/diasF: produção só nos dias cobertos pelo Golfleet (base dos indicadores de km e custo). */
export interface Acum { km: number; ped: number; comb: number; serv: number; notas: number; dias: number; servF: number; diasF: number }
export interface PorGasista { nome: string; regiao: string; antes: Acum; depois: Acum }
export interface HEPessoa { nome: string; antes: number; depois: number; antes100: number; depois100: number }
export interface Resultado {
  gasistas: PorGasista[];
  he: HEPessoa[];
  heDias: { antes: number; depois: number };
  cobertura: Record<string, Periodo | null>;
  avisos: string[];
  semDono: { km: number; ped: number; placas: string[] };
}

const vazio = (): Acum => ({ km: 0, ped: 0, comb: 0, serv: 0, notas: 0, dias: 0, servF: 0, diasF: 0 });
const dentro = (d: string, p: Periodo) => d >= p.de && d <= p.ate;
const diaUtil = (d: string) => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w > 0 && w < 6; };
export function somaDias(d: string, n: number) { return new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
function diasUteis(p: Periodo, cob: Periodo | null) {
  if (!cob) return 0;
  const de = p.de > cob.de ? p.de : cob.de, ate = p.ate < cob.ate ? p.ate : cob.ate;
  let n = 0;
  for (let d = de; d <= ate; d = somaDias(d, 1)) if (diaUtil(d)) n++;
  return n;
}

export function calcular(brutas: LinhaBruta[], placas: Placa[], notas: Nota[], cad: Gasista[], antes: Periodo, depois: Periodo): Resultado {
  const avisos: string[] = [];
  const cobertura: Record<string, Periodo | null> = { KM: null, PEDAGIO: null, COMB: null, HE: null };
  brutas.forEach(([t, , , d, a]) => {
    const c = cobertura[t] ?? (cobertura[t] = { de: d, ate: a || d });
    if (d < c.de) c.de = d;
    if ((a || d) > c.ate) c.ate = a || d;
  });
  const fase = (d: string) => (dentro(d, antes) ? 'antes' : dentro(d, depois) ? 'depois' : null);
  const porPlaca = new Map<string, Placa[]>();
  placas.forEach((p) => (porPlaca.get(p.placa) ?? porPlaca.set(p.placa, []).get(p.placa)!).push(p));
  const dono = (pl: string, d: string) => porPlaca.get(pl)?.find((p) => p.inicio <= d && (!p.fim || p.fim >= d))?.gasista ?? null;

  const regiaoCad = new Map(cad.map((g) => [g.nome, g.contrato]));
  const contaReg = new Map<string, { I: number; V: number }>();
  const G = new Map<string, PorGasista>();
  const pega = (nome: string) => G.get(nome) ?? G.set(nome, { nome, regiao: '', antes: vazio(), depois: vazio() }).get(nome)!;

  // produção
  const diasCom = new Set<string>();
  notas.forEach((n) => {
    const f = fase(n.d);
    if (!f || !n.g) return;
    const a = pega(n.g)[f];
    a.notas++;
    if (n.s === 'EXEC') a.serv++;
    const k = n.g + '|' + n.d;
    const cobre = !!cobertura.KM && dentro(n.d, cobertura.KM);
    if (n.s === 'EXEC' && cobre) a.servF++;
    if (!diasCom.has(k)) { diasCom.add(k); a.dias++; if (cobre) a.diasF++; }
    const r = contaReg.get(n.g) ?? contaReg.set(n.g, { I: 0, V: 0 }).get(n.g)!;
    n.c === 'VALE' ? r.V++ : r.I++;
  });

  // km por placa e dia → gasista; guarda para ratear combustível
  const kmPlaca = new Map<string, { d: string; km: number; g: string | null }[]>();
  const semDono = { km: 0, ped: 0, placas: new Set<string>() };
  brutas.forEach(([t, pl, , d, , v]) => {
    if (t !== 'KM' && t !== 'PEDAGIO') return;
    if (!porPlaca.has(pl)) return; // placa de outra área da empresa
    const g = dono(pl, d);
    if (t === 'KM') (kmPlaca.get(pl) ?? kmPlaca.set(pl, []).get(pl)!).push({ d, km: v, g });
    const f = fase(d);
    if (!f) return;
    if (!g) { semDono.placas.add(pl); t === 'KM' ? (semDono.km += v) : (semDono.ped += v); return; }
    const a = pega(g)[f];
    t === 'KM' ? (a.km += v) : (a.ped += v);
  });

  // combustível: total do mês da placa ÷ km do Golfleet no mesmo período → R$/km × km de cada dia
  let combSemKm = 0;
  brutas.forEach(([t, pl, , d, a, v]) => {
    if (t !== 'COMB' || !porPlaca.has(pl)) return;
    const dias = (kmPlaca.get(pl) ?? []).filter((x) => x.d >= d && x.d <= (a || d));
    const km = dias.reduce((s, x) => s + x.km, 0);
    if (!(km > 0)) { combSemKm++; return; }
    dias.forEach((x) => {
      const f = fase(x.d);
      if (!f || !x.g) return;
      pega(x.g)[f].comb += (v * x.km) / km;
    });
  });
  if (combSemKm) avisos.push(`${combSemKm} placa(s) com abastecimento mas sem km no Golfleet no mesmo período: o combustível delas ficou de fora.`);

  G.forEach((g) => {
    const c = regiaoCad.get(g.nome);
    const r = contaReg.get(g.nome);
    g.regiao = c || (r ? (r.V > r.I ? 'VALE' : 'INTERIOR') : '');
  });

  // horas extras por pessoa (nomes do Porto Net)
  const H = new Map<string, HEPessoa>();
  brutas.forEach(([t, , p, d, , v, v2]) => {
    if (t !== 'HE') return;
    const f = fase(d);
    if (!f) return;
    const h = H.get(p) ?? H.set(p, { nome: p, antes: 0, depois: 0, antes100: 0, depois100: 0 }).get(p)!;
    h[f] += v;
    h[f === 'antes' ? 'antes100' : 'depois100'] += v2;
  });

  return {
    gasistas: [...G.values()].filter((g) => g.antes.notas + g.depois.notas + g.antes.km + g.depois.km > 0).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    he: [...H.values()].sort((a, b) => b.antes + b.depois - (a.antes + a.depois)),
    heDias: { antes: diasUteis(antes, cobertura.HE), depois: diasUteis(depois, cobertura.HE) },
    cobertura,
    avisos,
    semDono: { km: semDono.km, ped: semDono.ped, placas: [...semDono.placas] },
  };
}

export function somar(l: Acum[]): Acum {
  return l.reduce((a, b) => ({ km: a.km + b.km, ped: a.ped + b.ped, comb: a.comb + b.comb, serv: a.serv + b.serv, notas: a.notas + b.notas, dias: a.dias + b.dias, servF: a.servF + b.servF, diasF: a.diasF + b.diasF }), vazio());
}

/** Indicadores comparáveis entre períodos de tamanhos diferentes. */
export function indicadores(a: Acum) {
  const div = (x: number, y: number) => (y > 0 ? x / y : NaN);
  return {
    servDia: div(a.serv, a.dias),
    kmDia: div(a.km, a.diasF),
    kmServ: div(a.km, a.servF),
    custoDia: div(a.ped + a.comb, a.diasF),
    custoServ: div(a.ped + a.comb, a.servF),
    pedServ: div(a.ped, a.servF),
    combServ: div(a.comb, a.servF),
  };
}
