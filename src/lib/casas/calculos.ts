/** Situação de cada serviço, totais por Lecom e o que precisa ser conferido. */
import type { CasDados, ItemCas, LecomCas, NotaCas, PortalCas, Servico, Situacao } from './tipos';

/** Status do SAP que liberam a medição (definido pela equipe). */
export const LIBERADOS = ['EXEC', 'RCAD', 'REXE'];
export const liberado = (sap: string) => LIBERADOS.includes(sap.trim().split(/\s+/)[0]?.toUpperCase());
export const finalizado = (l?: LecomCas) => /^FINALIZAD/i.test(l?.status ?? '');

export interface Unidade {
  k: string;
  n: NotaCas;
  serv: Servico;
  data: string | null;
  itens: ItemCas[];
  /** null = sem valor na planilha (ramal ainda não tem). */
  valor: number | null;
  lecom: string;
  lec?: LecomCas;
  id: string;
  p?: PortalCas;
  sit: Situacao;
  /** Já apareceu numa planilha de medição. */
  naPlanilha: boolean;
  /** O Lecom veio da planilha de medição (só muda lá). */
  daPlanilha: boolean;
}
export interface LecomCalc {
  lecom: string;
  c?: LecomCas;
  unidades: Unidade[];
  soma: number;
}
export interface AlertaCas { tipo: 'ID' | 'LECOM' | 'REPETIDO'; texto: string; detalhe: string; nota?: string; lecom?: string }

const maior = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);

export function calcular(d: CasDados) {
  const itens = new Map<string, ItemCas[]>();
  d.itens.forEach((i) => { const k = `${i.nota}|${i.serv}`; (itens.get(k) ?? itens.set(k, []).get(k)!).push(i); });
  const portal = new Map(d.portal.map((p) => [p.k, p]));
  const lecs = new Map(d.lecoms.map((l) => [l.lecom, l]));
  const unidades: Unidade[] = [];
  d.notas.forEach((n) => (['RAMAL', 'INTERNA'] as Servico[]).forEach((serv) => {
    const base = `${n.nota}|${serv}`;
    const todos = itens.get(base) ?? [];
    const data = (serv === 'RAMAL' ? n.ramal : maior(n.interna, n.ligacao)) ?? todos.reduce<string | null>((m, i) => maior(m, i.data), null);
    if (!todos.length && !(data && data >= d.desde)) return;
    const id = n.id || n.gId;
    // a mesma nota pode ter serviços em Lecoms diferentes (ex.: a taxa de deslocamento no "Res"): cada Lecom é uma linha
    const doArquivo = [...new Set(todos.map((i) => i.lecom))].filter(Boolean).sort();
    const semLecom = todos.filter((i) => !i.lecom);
    const grupos = [...doArquivo.map((l) => ({ k: `${base}|${l}`, l, its: todos.filter((i) => i.lecom === l) })), ...(semLecom.length || !doArquivo.length ? [{ k: base, l: '', its: semLecom }] : [])];
    grupos.forEach(({ k, l, its }) => {
      const p = l ? undefined : portal.get(k);
      const lecom = l || p?.lecom || '';
      const lec = lecom ? lecs.get(lecom) : undefined;
      const sit: Situacao = lecom ? (!lec ? 'LECOM_FORA' : finalizado(lec) ? 'PAGO' : 'COM_LECOM')
        : !n.sap ? 'SEM_SAP'
        : !liberado(n.sap) ? 'SAP_PENDENTE'
        : serv === 'RAMAL' && !id ? 'SEM_ID'
        : its.length && !p?.verificado ? 'CONFERIR' : 'PRONTO';
      const comValor = its.filter((i) => i.total !== null);
      unidades.push({ k, n, serv, data, itens: its, valor: comValor.length ? comValor.reduce((s, i) => s + i.total!, 0) : null, lecom, lec, id, p, sit, naPlanilha: its.length > 0, daPlanilha: !!l });
    });
  }));

  const porLecom = new Map<string, LecomCalc>();
  const pega = (l: string) => porLecom.get(l) ?? porLecom.set(l, { lecom: l, c: lecs.get(l), unidades: [], soma: 0 }).get(l)!;
  d.lecoms.forEach((l) => pega(l.lecom));
  unidades.forEach((u) => { if (u.lecom) { const x = pega(u.lecom); x.unidades.push(u); x.soma += u.valor ?? 0; } });
  const lecoms = [...porLecom.values()];

  const alertas: AlertaCas[] = [];
  const vistas = new Set<string>();
  unidades.forEach((u) => {
    if (vistas.has(`${u.n.nota}|${u.serv}`)) return;
    vistas.add(`${u.n.nota}|${u.serv}`);
    if (u.serv === 'RAMAL' && u.n.idPlan && u.n.idPlan !== u.id)
      alertas.push({ tipo: 'ID', nota: u.n.nota, texto: `Nota ${u.n.nota}: a planilha de medição mostra o ID ${u.n.idPlan}, mas ${u.id ? `o certo é ${u.id}` : 'ela ainda não tem ID no SAP nem no GESC'}.`, detalhe: 'O portal usa o ID do SAP. Confira se a nota não foi medida com o ID errado.' });
    if (u.serv === 'RAMAL' && u.n.id && u.n.gId && u.n.id !== u.n.gId)
      alertas.push({ tipo: 'ID', nota: u.n.nota, texto: `Nota ${u.n.nota}: ID ${u.n.id} no SAP e ${u.n.gId} no GESC.`, detalhe: 'O portal usa o do SAP.' });
    const vis = new Map<string, ItemCas[]>();
    (itens.get(`${u.n.nota}|${u.serv}`) ?? []).forEach((i) => { if (i.cod && i.total) (vis.get(i.cod) ?? vis.set(i.cod, []).get(i.cod)!).push(i); });
    const rep = [...vis.values()].filter((l) => l.length > 1);
    if (rep.length) alertas.push({ tipo: 'REPETIDO', nota: u.n.nota, texto: `Nota ${u.n.nota}: ${rep.length === 1 ? 'um serviço aparece' : `${rep.length} serviços aparecem`} mais de uma vez na medição.`, detalhe: rep.map((l) => `${l[0].descr}: ${l.map((i) => `${i.mes.slice(5)}/${i.mes.slice(0, 4)}, linha ${i.linha}`).join(' e ')}`).join(' · ') });
  });
  const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  lecoms.forEach((x) => {
    if (!x.c) { alertas.push({ tipo: 'LECOM', lecom: x.lecom, texto: `Lecom ${x.lecom} está nas planilhas de medição, mas não no controle de Lecom.`, detalhe: `${x.unidades.length} nota(s). Sem o controle não dá para saber se foi pago.` }); return; }
    if (!x.unidades.length) { alertas.push({ tipo: 'LECOM', lecom: x.lecom, texto: `Lecom ${x.lecom} está no controle, mas nenhuma nota aponta para ele.`, detalhe: `${x.c.qtd ?? '?'} nota(s), ${x.c.valor === null ? 'sem valor' : real(x.c.valor)} no controle.` }); return; }
    const difQ = x.c.qtd !== null && x.c.qtd !== x.unidades.length;
    const semValor = x.unidades.every((u) => u.valor === null);
    const difV = !semValor && x.c.valor !== null && Math.abs(x.c.valor - x.soma) > 0.05;
    if (difQ || difV) alertas.push({ tipo: 'LECOM', lecom: x.lecom, texto: `Lecom ${x.lecom}: o controle não bate com as planilhas de medição.`, detalhe: `Controle: ${x.c.qtd ?? '?'} nota(s), ${x.c.valor === null ? '—' : real(x.c.valor)} · Planilhas: ${x.unidades.length} nota(s)${semValor ? '' : `, ${real(x.soma)}`}` });
  });
  const soma = (l: LecomCas[]) => l.reduce((s, x) => s + (x.valor ?? 0), 0);
  return {
    unidades,
    lecoms,
    alertas,
    recebido: soma(d.lecoms.filter((l) => finalizado(l))),
    aReceber: soma(d.lecoms.filter((l) => !finalizado(l))),
  };
}
export type Calculo = ReturnType<typeof calcular>;
