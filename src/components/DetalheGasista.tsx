import type { ReactNode } from 'react';
import type { Dados, Filtros } from '@/lib/types';
import { agrupar, calcular, janela, ordenarMapa, porGasista, type Janela, type Recorte } from '@/lib/motor';
import { faixas, resolverGran, ROTULO_GRAN, type Granularidade } from '@/lib/datas';
import { fmtBRL, fmtInt, fmtP } from '@/lib/utils';

function Mini({ titulo, extra, cab, linhas }: { titulo: string; extra?: string; cab: [string, boolean?][]; linhas: ReactNode[][] }) {
  return (
    <div className="flex max-h-[320px] min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--vg-line)] bg-card/70">
      <p className="flex items-center justify-between gap-2 border-b border-[var(--vg-line)] px-3 py-2 text-[12px] font-semibold">
        {titulo}
        {extra && <span className="font-normal text-muted">{extra}</span>}
      </p>
      <div className="overflow-auto">
        <table className="w-full text-[12px]">
          <thead className="sticky top-0 bg-[var(--vg-raised)] backdrop-blur">
            <tr>{cab.map(([c, n]) => <th key={c} className={`px-3 py-1.5 font-semibold text-muted ${n ? 'text-right' : 'text-left'}`}>{c}</th>)}</tr>
          </thead>
          <tbody>
            {linhas.length === 0 && <tr><td colSpan={cab.length} className="px-3 py-3 text-muted">Sem registros</td></tr>}
            {linhas.map((l, i) => (
              <tr key={i} className="border-t border-[var(--vg-line)]">
                {l.map((c, j) => <td key={j} className={`px-3 py-1.5 ${cab[j][1] ? 'tabular whitespace-nowrap text-right' : ''}`}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Painel expansível com tudo sobre um gasista no recorte atual. */
export function DetalheGasista({ gasista, recorte, dados, f, gran, dia }: { gasista: string; recorte: Recorte; dados: Dados; f: Filtros; gran: Granularidade; dia: number }) {
  const notas = recorte.nf.filter((n) => n.g === gasista);
  const H: [string, boolean?][] = [['Item'], ['Total', true], ['EXEC', true], ['NEXEC', true], ['% NEXEC', true]];
  const linhasDe = (campo: 'ci' | 'sg' | 't') =>
    agrupar(notas, campo)
      .sort((a, b) => b.t - a.t)
      .map((g) => [g.chave, fmtInt(g.t), fmtInt(g.e), <span key="n" className={g.n ? 'text-brand' : ''}>{fmtInt(g.n)}</span>, fmtP(g.pn)]);
  const motivos = new Map<string, number>();
  notas.forEach((n) => n.s === 'NEXEC' && motivos.set(n.m || 'Sem motivo informado', (motivos.get(n.m || 'Sem motivo informado') || 0) + 1));
  const w: Janela = recorte.w;
  const g = resolverGran(gran, w.de, w.ate);
  const porFaixa: ReactNode[][] = [];
  for (const fx of faixas(w.de, w.ate, g, dia)) {
    const r = calcular(dados, { ...f, g: gasista }, janela(fx.de, fx.ate));
    porGasista(r, true).forEach((x) => porFaixa.push([fx.rotulo, x.c, fmtInt(x.t), fmtInt(x.e), fmtInt(x.n), fmtBRL(x.tot), fmtBRL(x.cpe)]));
  }
  return (
    <div className="grid gap-3 p-4 sm:grid-cols-2 2xl:grid-cols-3">
      <Mini titulo="Tipos de serviço" extra={`${fmtInt(notas.length)} notas`} cab={H} linhas={linhasDe('t')} />
      <Mini titulo="Motivos / contexto NEXEC" extra={`${fmtInt([...motivos.values()].reduce((a, b) => a + b, 0))} NEXEC`} cab={[['Motivo'], ['Qtd.', true]]} linhas={ordenarMapa(motivos).map(([k, v]) => [k, fmtInt(v)])} />
      <Mini titulo="Municípios" cab={H} linhas={linhasDe('ci')} />
      <Mini titulo="Seguimentos" cab={H} linhas={linhasDe('sg')} />
      <div className="sm:col-span-2">
        <Mini titulo={`Por ${ROTULO_GRAN[g]} e contrato`} cab={[['Período'], ['Contrato'], ['Total', true], ['EXEC', true], ['NEXEC', true], ['Custo', true], ['R$/EXEC', true]]} linhas={porFaixa} />
      </div>
    </div>
  );
}
