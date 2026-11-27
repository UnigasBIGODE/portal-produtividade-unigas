import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn, fmtBRL, fmtInt, fmtP, ok } from '@/lib/utils';

export interface Coluna<T> {
  k: string;
  rotulo: ReactNode;
  /** Valor usado para ordenar (padrão: linha[k]). */
  valor?: (l: T) => number | string | null | undefined;
  /** Conteúdo da célula (padrão: formata pelo tipo). */
  celula?: (l: T, i: number) => ReactNode;
  tipo?: 'texto' | 'int' | 'brl' | 'pct' | 'barra';
  num?: boolean;
  semOrdem?: boolean;
  className?: string;
  /** Some em telas menores (evita rolagem horizontal). */
  esconder?: 'md' | 'lg' | 'xl' | '2xl' | '3xl';
}

const ESCONDER = { md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell', '2xl': 'hidden 2xl:table-cell', '3xl': 'hidden min-[1800px]:table-cell' };

function formatar<T>(c: Coluna<T>, l: T) {
  const v = (c.valor ? c.valor(l) : (l as Record<string, unknown>)[c.k]) as number;
  switch (c.tipo) {
    case 'int':
      return fmtInt(v);
    case 'brl':
      return v ? fmtBRL(v) : <span className="text-muted">—</span>;
    case 'pct':
      return fmtP(v);
    case 'barra':
      return ok(v) ? (
        <span className="inline-flex items-center justify-end gap-2">
          <span className="relative h-1.5 w-14 overflow-hidden rounded-full bg-[var(--vg-track)]">
            <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${Math.min(100, v)}%` }} />
          </span>
          {fmtP(v)}
        </span>
      ) : (
        '—'
      );
    default:
      return String(v ?? '—');
  }
}

/**
 * Tabela com ordenação por qualquer coluna, linha de total fixa e detalhe expansível.
 * Mostra todos os registros (sem paginação), com rolagem interna.
 */
export function TabelaDados<T>({
  linhas,
  colunas,
  chave,
  ordemInicial,
  rodape,
  detalhe,
  aberto,
  vazio = 'Nenhum registro para os filtros atuais.',
  alturaMax = 640,
  numerar,
  onLinha,
}: {
  linhas: T[];
  colunas: Coluna<T>[];
  chave: (l: T) => string;
  ordemInicial?: { k: string; d: 1 | -1 };
  rodape?: Record<string, ReactNode>;
  detalhe?: (l: T) => ReactNode;
  aberto?: Set<string>;
  vazio?: ReactNode;
  alturaMax?: number;
  numerar?: boolean;
  onLinha?: (l: T) => void;
}) {
  const [ord, setOrd] = useState(ordemInicial ?? { k: colunas[0].k, d: 1 as 1 | -1 });
  // o detalhe expandido fica preso à largura visível (não rola junto com a tabela larga)
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    if (!caixa.current) return;
    const ro = new ResizeObserver(([e]) => setLargura(e.contentRect.width));
    ro.observe(caixa.current);
    return () => ro.disconnect();
  }, []);
  const ordenadas = useMemo(() => {
    const col = colunas.find((c) => c.k === ord.k);
    if (!col) return linhas;
    const get = col.valor ?? ((l: T) => (l as Record<string, unknown>)[col.k] as number | string);
    return [...linhas].sort((a, b) => {
      const x = get(a), y = get(b);
      if (typeof x === 'string' || typeof y === 'string') return ord.d * String(x ?? '').localeCompare(String(y ?? ''), 'pt-BR');
      const nx = ok(x) ? x : -Infinity, ny = ok(y) ? y : -Infinity;
      return ord.d * (nx - ny);
    });
  }, [linhas, colunas, ord]);
  const todas: Coluna<T>[] = numerar ? [{ k: '#', rotulo: '#', semOrdem: true, num: true, celula: (_l, i) => <span className="text-muted">{i + 1}</span>, className: 'w-10' }, ...colunas] : colunas;

  return (
    <div ref={caixa} className="overflow-auto rounded-2xl" style={{ maxHeight: alturaMax }}>
      <table className="w-full border-separate border-spacing-0 text-[13px]">
        <thead className="sticky top-0 z-[2]">
          <tr>
            {todas.map((c) => {
              const ativo = ord.k === c.k;
              return (
                <th
                  key={c.k}
                  scope="col"
                  aria-sort={ativo ? (ord.d > 0 ? 'ascending' : 'descending') : 'none'}
                  className={cn('whitespace-nowrap bg-[var(--vg-raised)] px-3 py-2.5 text-[12px] font-semibold text-[var(--vg-muted)] backdrop-blur first:rounded-l-xl last:rounded-r-xl', (c.num || (c.tipo && c.tipo !== 'texto')) && 'text-right', c.esconder && ESCONDER[c.esconder], c.className)}
                >
                  {c.semOrdem ? (
                    c.rotulo
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOrd((o) => ({ k: c.k, d: o.k === c.k ? ((-o.d) as 1 | -1) : c.tipo && c.tipo !== 'texto' ? -1 : 1 }))}
                      className={cn('inline-flex items-center gap-1 hover:text-fg', ativo && 'text-fg')}
                    >
                      {c.rotulo}
                      {ativo ? ord.d > 0 ? <ArrowUp className="h-3 w-3 text-brand" /> : <ArrowDown className="h-3 w-3 text-brand" /> : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {ordenadas.length === 0 && (
            <tr>
              <td colSpan={todas.length} className="px-3 py-10 text-center text-muted">
                {vazio}
              </td>
            </tr>
          )}
          {ordenadas.map((l, i) => {
            const k = chave(l);
            const ab = !!detalhe && !!aberto?.has(k);
            return (
              <Fragment key={k}>
                <tr onClick={onLinha ? () => onLinha(l) : undefined} className={cn('group transition-colors hover:bg-fg/[0.03]', ab && 'bg-brand/[0.05]', onLinha && 'cursor-pointer')}>
                  {todas.map((c) => (
                    <td key={c.k} className={cn('whitespace-nowrap border-b border-[var(--vg-line)] px-3 py-2.5', (c.num || (c.tipo && c.tipo !== 'texto')) && 'tabular text-right', c.esconder && ESCONDER[c.esconder], c.className)}>
                      {c.celula ? c.celula(l, i) : formatar(c, l)}
                    </td>
                  ))}
                </tr>
                {ab && (
                  <tr>
                    <td colSpan={todas.length} className="border-b border-[var(--vg-line)] bg-[var(--vg-inner)] p-0">
                      <div className="sticky left-0" style={{ width: largura || undefined }}>{detalhe!(l)}</div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
        {rodape && ordenadas.length > 0 && (
          <tfoot className="sticky bottom-0 z-[2]">
            <tr>
              {todas.map((c) => (
                <td key={c.k} className={cn('whitespace-nowrap border-t border-line bg-[var(--vg-raised)] px-3 py-2.5 font-semibold backdrop-blur', (c.num || (c.tipo && c.tipo !== 'texto')) && 'tabular text-right', c.esconder && ESCONDER[c.esconder], c.className)}>
                  {rodape[c.k] ?? ''}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
