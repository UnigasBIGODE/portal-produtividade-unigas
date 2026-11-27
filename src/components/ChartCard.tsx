import type { ReactNode } from 'react';
import { Skeleton } from './ui';
import { cn } from '@/lib/utils';

/** Painel de vidro com título, descrição, ações e corpo (gráfico, tabela…). */
export function ChartCard({
  title,
  description,
  acao,
  children,
  carregando,
  className,
  atraso = 0,
}: {
  title: ReactNode;
  description?: ReactNode;
  acao?: ReactNode;
  children?: ReactNode;
  carregando?: boolean;
  className?: string;
  atraso?: number;
}) {
  return (
    <section data-vg-entra className={cn('vg-painel anim-fade-up flex min-w-0 flex-col p-5', className)} style={{ ['--d' as string]: `${atraso * 1000}ms` }}>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
          {description && <p className="mt-0.5 text-[12.5px] text-[var(--vg-muted)]">{description}</p>}
        </div>
        {acao && <div className="flex flex-wrap items-center gap-2">{acao}</div>}
      </header>
      {carregando ? <Skeleton className="h-[260px] w-full" /> : children}
    </section>
  );
}

/** Alternador compacto (Volume / %) usado nos gráficos. */
export function Alternador<T extends string>({ valor, onChange, opcoes, rotulo }: { valor: T; onChange: (v: T) => void; opcoes: { v: T; r: string }[]; rotulo: string }) {
  return (
    <div role="group" aria-label={rotulo} className="vg-segmento inline-flex rounded-full p-0.5">
      {opcoes.map((o) => (
        <button
          key={o.v}
          type="button"
          aria-pressed={valor === o.v}
          onClick={() => onChange(o.v)}
          className={cn('rounded-full px-3 py-1 text-[12px] font-semibold transition-colors', valor === o.v ? 'bg-primary text-primary-fg shadow-sm' : 'text-muted hover:text-fg')}
        >
          {o.r}
        </button>
      ))}
    </div>
  );
}
