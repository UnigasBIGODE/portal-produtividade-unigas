/**
 * Mapa de calor em tabela (como no Looker Studio): Gasista › Cidade › Seguimento × EXEC / NEXEC,
 * com a cor de cada célula proporcional ao valor. Grupos recolhíveis e cliques que filtram o painel.
 */
import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Nota } from '@/lib/types';
import { cn, fmtInt, fmtP } from '@/lib/utils';

export type Dim = 'g' | 'ci' | 'sg' | 't' | 'c' | 'm';
export const ROTULO_DIM: Record<Dim, string> = { g: 'Gasista', ci: 'Cidade', sg: 'Seguimento', t: 'Tipo de serviço', c: 'Contrato', m: 'Motivo NEXEC' };
export const HIERARQUIAS: { id: string; dims: Dim[] }[] = [
  { id: 'g-ci-sg', dims: ['g', 'ci', 'sg'] },
  { id: 'ci-g-sg', dims: ['ci', 'g', 'sg'] },
  { id: 'sg-ci-g', dims: ['sg', 'ci', 'g'] },
  { id: 'g-t', dims: ['g', 't'] },
  { id: 'ci-sg', dims: ['ci', 'sg'] },
  { id: 'c-g', dims: ['c', 'g'] },
  { id: 'g-m', dims: ['g', 'm'] },
];

interface No {
  chave: string;
  e: number;
  n: number;
  filhos: Map<string, No>;
}
interface Linha {
  id: string;
  chaves: string[];
  nivel: number; // profundidade da linha (0 = subtotal do 1º nível recolhido)
  folha: boolean;
  primeiro: boolean[];
  e: number;
  n: number;
}

const valorDim = (n: Nota, d: Dim) => (d === 'm' ? n.m || (n.s === 'NEXEC' ? 'Sem motivo informado' : '') : (n[d] as string)) || '—';

export function TabelaCalor({
  notas,
  dims,
  medida,
  onFiltrar,
  onHover,
  destacada,
  alturaMax = 560,
}: {
  notas: Nota[];
  dims: Dim[];
  medida: 'volume' | 'pct';
  onFiltrar: (d: Dim, v: string) => void;
  onHover?: (cidade: string | null) => void;
  destacada?: string | null;
  alturaMax?: number;
}) {
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const base = dims.includes('m') ? notas.filter((n) => n.s === 'NEXEC') : notas;

  const raiz = useMemo(() => {
    const r: No = { chave: '', e: 0, n: 0, filhos: new Map() };
    for (const nota of base) {
      let no = r;
      const ex = nota.s === 'EXEC';
      ex ? r.e++ : r.n++;
      for (const d of dims) {
        const k = valorDim(nota, d);
        let f = no.filhos.get(k);
        if (!f) no.filhos.set(k, (f = { chave: k, e: 0, n: 0, filhos: new Map() }));
        ex ? f.e++ : f.n++;
        no = f;
      }
    }
    return r;
  }, [base, dims]);

  const linhas = useMemo(() => {
    const out: Linha[] = [];
    const ordenar = (m: Map<string, No>) => [...m.values()].sort((a, b) => b.e + b.n - (a.e + a.n) || a.chave.localeCompare(b.chave, 'pt-BR'));
    const descer = (no: No, caminho: string[], prim: boolean[]) => {
      const filhos = ordenar(no.filhos);
      filhos.forEach((f, i) => {
        const ch = [...caminho, f.chave];
        // a célula de um nível só aparece na primeira linha do grupo
        const primeiro = prim.map((x) => x && i === 0).concat(true);
        if (ch.length === 1 && recolhidos.has(f.chave)) {
          out.push({ id: ch.join('›'), chaves: ch, nivel: 1, folha: false, primeiro, e: f.e, n: f.n });
          return;
        }
        if (ch.length === dims.length) out.push({ id: ch.join('›'), chaves: ch, nivel: ch.length, folha: true, primeiro, e: f.e, n: f.n });
        else descer(f, ch, primeiro);
      });
    };
    descer(raiz, [], []);
    return out;
  }, [raiz, recolhidos, dims.length]);

  const maxE = Math.max(1, ...linhas.map((l) => (medida === 'pct' ? (l.e / (l.e + l.n || 1)) * 100 : l.e)));
  const maxN = Math.max(1, ...linhas.map((l) => (medida === 'pct' ? (l.n / (l.e + l.n || 1)) * 100 : l.n)));
  const totais1 = useMemo(() => new Map([...raiz.filhos.values()].map((f) => [f.chave, f.e + f.n])), [raiz]);
  const iCidade = dims.indexOf('ci');
  const todos = [...raiz.filhos.keys()];

  const celulaCalor = (v: number, max: number, tipo: 'e' | 'n', total: number) => {
    const val = medida === 'pct' ? (total ? (v / total) * 100 : 0) : v;
    const a = val ? 0.1 + 0.78 * (val / max) : 0;
    const cor = tipo === 'e' ? `rgb(var(--chart-hi) / ${a.toFixed(3)})` : `rgb(var(--brand) / ${a.toFixed(3)})`;
    return (
      <td className="tabular border-b border-[var(--vg-line)] px-0 py-0 text-right">
        <span className={cn('block px-3 py-[7px] font-semibold transition-colors', a > 0.5 ? (tipo === 'e' ? 'text-[rgb(var(--card))]' : 'text-white') : 'text-[var(--vg-ink)]')} style={{ background: cor }}>
          {val ? (medida === 'pct' ? fmtP(val) : fmtInt(val)) : <span className="font-normal text-muted">-</span>}
        </span>
      </td>
    );
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--vg-muted)]">
        <span>
          {fmtInt(linhas.length)} linhas · {fmtInt(raiz.filhos.size)} {ROTULO_DIM[dims[0]].toLowerCase()}
          {dims[0] === 'ci' ? 's' : dims[0] === 'g' ? 's' : ''}
        </span>
        {dims.length > 1 && (
          <span className="flex gap-1">
            <button className="rounded-full px-2.5 py-1 font-semibold hover:bg-fg/5 hover:text-fg" onClick={() => setRecolhidos(new Set())}>Expandir tudo</button>
            <button className="rounded-full px-2.5 py-1 font-semibold hover:bg-fg/5 hover:text-fg" onClick={() => setRecolhidos(new Set(todos))}>Recolher tudo</button>
          </span>
        )}
      </div>
      <div className="overflow-auto rounded-2xl border border-[var(--vg-line)]" style={{ maxHeight: alturaMax }} onMouseLeave={() => onHover?.(null)}>
        <table className="w-full border-separate border-spacing-0 text-[12.5px]">
          <thead className="sticky top-0 z-[2]">
            <tr>
              <th colSpan={dims.length} className="bg-[var(--vg-raised)] px-3 pt-2 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--vg-muted)] backdrop-blur" />
              <th colSpan={4} className="bg-[var(--vg-raised)] px-3 pt-2 text-right text-[12px] font-bold text-[var(--vg-ink)] backdrop-blur">
                Status usuário / {medida === 'pct' ? '% da linha' : 'quantidade de notas'}
              </th>
            </tr>
            <tr>
              {dims.map((d) => (
                <th key={d} className="whitespace-nowrap border-b border-line bg-[var(--vg-raised)] px-3 py-2 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--vg-muted)] backdrop-blur">
                  {ROTULO_DIM[d]}
                </th>
              ))}
              <th className="w-[90px] border-b border-line bg-[var(--vg-raised)] px-3 py-2 text-right text-[11.5px] font-semibold uppercase text-[var(--vg-muted)] backdrop-blur">EXEC</th>
              <th className="w-[90px] border-b border-line bg-[var(--vg-raised)] px-3 py-2 text-right text-[11.5px] font-semibold uppercase text-[var(--vg-muted)] backdrop-blur">NEXEC</th>
              <th className="hidden w-[80px] border-b border-line bg-[var(--vg-raised)] px-3 py-2 text-right text-[11.5px] font-semibold uppercase text-[var(--vg-muted)] backdrop-blur sm:table-cell">Total</th>
              <th className="hidden w-[80px] border-b border-line bg-[var(--vg-raised)] px-3 py-2 text-right text-[11.5px] font-semibold uppercase text-[var(--vg-muted)] backdrop-blur sm:table-cell">% NEXEC</th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr>
                <td colSpan={dims.length + 4} className="px-3 py-10 text-center text-muted">
                  Nenhuma nota para os filtros atuais.
                </td>
              </tr>
            )}
            {linhas.map((l) => {
              const total = l.e + l.n;
              const cidade = iCidade >= 0 ? l.chaves[iCidade] : null;
              const recolhido = !l.folha;
              const novoGrupo = l.primeiro[0];
              return (
                <Fragment key={l.id}>
                  <tr
                    onMouseEnter={() => onHover?.(cidade ?? null)}
                    className={cn('group transition-colors hover:bg-fg/[0.035]', cidade && destacada === cidade && 'bg-brand/[0.05]', novoGrupo && '[&>td]:border-t [&>td]:border-t-[var(--vg-line)]')}
                  >
                    {dims.map((d, j) => {
                      const mostra = j === 0 ? l.primeiro[0] : l.primeiro[j] || recolhido;
                      const valor = l.chaves[j];
                      if (j > 0 && recolhido)
                        return (
                          <td key={d} className="border-b border-[var(--vg-line)] px-3 py-[7px] text-[12px] italic text-muted">
                            {j === 1 ? `${raiz.filhos.get(l.chaves[0])?.filhos.size ?? 0} ${ROTULO_DIM[dims[1]].toLowerCase()}(s)` : ''}
                          </td>
                        );
                      return (
                        <td key={d} className={cn('max-w-[220px] border-b border-[var(--vg-line)] px-3 py-[7px]', j === 0 ? 'font-semibold text-[var(--vg-ink)]' : 'text-[var(--vg-ink)]', !mostra && 'text-transparent')}>
                          {mostra && valor !== undefined && (
                            <span className="flex min-w-0 items-center gap-1">
                              {j === 0 && dims.length > 1 && (
                                <button
                                  onClick={() => setRecolhidos((s) => { const n = new Set(s); n.has(valor) ? n.delete(valor) : n.add(valor); return n; })}
                                  className="-ml-1 grid h-5 w-5 shrink-0 place-items-center rounded-md text-muted hover:bg-fg/10 hover:text-fg"
                                  aria-label={recolhido ? `Expandir ${valor}` : `Recolher ${valor}`}
                                  aria-expanded={!recolhido}
                                >
                                  {recolhido ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                </button>
                              )}
                              <button onClick={() => onFiltrar(d, valor)} className="truncate text-left hover:text-brand hover:underline" title={`Filtrar ${ROTULO_DIM[d].toLowerCase()}: ${valor}${j === 0 ? ` (${fmtInt(totais1.get(valor) ?? 0)} notas)` : ''}`}>
                                {valor}
                              </button>
                            </span>
                          )}
                        </td>
                      );
                    })}
                    {celulaCalor(l.e, maxE, 'e', total)}
                    {celulaCalor(l.n, maxN, 'n', total)}
                    <td className="tabular hidden border-b border-[var(--vg-line)] px-3 py-[7px] text-right font-semibold sm:table-cell">{fmtInt(total)}</td>
                    <td className={cn('tabular hidden border-b border-[var(--vg-line)] px-3 py-[7px] text-right sm:table-cell', total && (l.n / total) * 100 >= 20 ? 'font-semibold text-brand' : 'text-[var(--vg-muted)]')}>{fmtP(total ? (l.n / total) * 100 : NaN)}</td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
          {linhas.length > 0 && (
            <tfoot className="sticky bottom-0 z-[2]">
              <tr>
                <td colSpan={dims.length} className="border-t border-line bg-[var(--vg-raised)] px-3 py-2 font-semibold backdrop-blur">Total geral</td>
                <td className="tabular border-t border-line bg-[var(--vg-raised)] px-3 py-2 text-right font-semibold backdrop-blur">{fmtInt(raiz.e)}</td>
                <td className="tabular border-t border-line bg-[var(--vg-raised)] px-3 py-2 text-right font-semibold text-brand backdrop-blur">{fmtInt(raiz.n)}</td>
                <td className="tabular hidden border-t border-line bg-[var(--vg-raised)] px-3 py-2 text-right font-semibold backdrop-blur sm:table-cell">{fmtInt(raiz.e + raiz.n)}</td>
                <td className="tabular hidden border-t border-line bg-[var(--vg-raised)] px-3 py-2 text-right font-semibold backdrop-blur sm:table-cell">{fmtP(raiz.e + raiz.n ? (raiz.n / (raiz.e + raiz.n)) * 100 : NaN)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
