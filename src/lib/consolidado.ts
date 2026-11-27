import { calcular, janela, porGasista, maior } from './motor';
import { faixas, fmtD, resolverGran, type Granularidade } from './datas';
import type { Dados, Filtros } from './types';
import type { Janela } from './motor';
import { exportarExcel } from './exportar';

const r2 = (v: number) => (isFinite(v) ? Math.round(v * 100) / 100 : '');

/** Planilha consolidada: uma linha por período (dia/semana/mês/ciclo) × contrato × gasista. */
export async function exportarConsolidado(dados: Dados, f: Filtros, w: Janela, gran: Granularidade, dia: number) {
  const g = resolverGran(gran, w.de, w.ate);
  const linhas: Record<string, unknown>[] = [];
  for (const fx of faixas(w.de, w.ate, g, dia)) {
    const rec = calcular(dados, f, janela(fx.de, fx.ate));
    porGasista(rec, true)
      .sort((a, b) => a.c.localeCompare(b.c) || a.g.localeCompare(b.g, 'pt-BR'))
      .forEach((r) =>
        linhas.push({
          De: fmtD(fx.de),
          'Até': fmtD(fx.ate),
          Contrato: r.c,
          Gasista: r.g,
          'Total notas': r.t,
          EXEC: r.e,
          NEXEC: r.n,
          '% NEXEC': r2(r.pn),
          'Salário/Encargos (R$)': r2(r.sal),
          'Combustível (R$)': r2(r.comb),
          'Pedágio (R$)': r2(r.ped),
          'Outras despesas (R$)': r2(r.out),
          'Custo total (R$)': r2(r.tot),
          'Custo por EXEC (R$)': r2(r.cpe),
          'Custo absorvido NEXEC (R$)': r2(r.desperdicio),
          'Receita EXEC (R$)': r2(r.receita),
          'Margem (R$)': r2(r.margem),
          'Meta CI': r.meta ? Math.round(r.meta) : '',
          'Atingimento meta (%)': r2(r.at),
          'Principal motivo NEXEC': maior(r.motivos)?.[0] ?? '',
          'Município com mais NEXEC': maior(r.cidadesNexec)?.[0] ?? '',
        }),
      );
  }
  const rec = calcular(dados, f, w);
  const notas = rec.nf.map((n) => ({ Nota: n.n, Data: fmtD(n.d), Contrato: n.c, Status: n.s, 'Tipo de serviço': n.t, Cidade: n.ci, Gasista: n.g, Seguimento: n.sg, 'Motivo NEXEC': n.m, 'Preço Comgás (R$)': Number.isFinite(n.v) ? n.v : '' }));
  await exportarExcel(
    [
      { nome: 'Consolidado', linhas },
      { nome: 'Notas do período', linhas: notas.slice(0, 200000) },
    ],
    `produtividade_${w.de}_a_${w.ate}`,
  );
  return linhas.length;
}
