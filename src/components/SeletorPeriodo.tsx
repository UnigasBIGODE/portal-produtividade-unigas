/**
 * Seletor de período (De / Até) no visual do portal: calendário de vidro com
 * seleção de intervalo, pré-visualização ao passar o mouse e atalhos ao lado.
 * Substitui o calendário nativo do navegador, que não aceita estilo.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { ATALHOS, atalhoAtual, faixaAtalho, fmtD, hoje, isoDe, type Atalho } from '@/lib/datas';
import { cn } from '@/lib/utils';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function somarMes(y: number, m: number, n: number) {
  const t = y * 12 + (m - 1) + n;
  return { y: Math.floor(t / 12), m: (t % 12) + 1 };
}

function diasDoMes(y: number, m: number) {
  const primeiro = new Date(y, m - 1, 1).getDay();
  const total = new Date(y, m, 0).getDate();
  const out: (string | null)[] = Array.from({ length: primeiro }, () => null);
  for (let d = 1; d <= total; d++) out.push(isoDe(y, m, d));
  while (out.length % 7) out.push(null);
  return out;
}

export function SeletorPeriodo({
  de,
  ate,
  efetivo,
  onChange,
  cicloDia,
  dataMin,
  dataMax,
}: {
  de: string;
  ate: string;
  /** Período realmente usado (quando de/ate estão vazios = todo o histórico). */
  efetivo: { de: string; ate: string };
  onChange: (r: { de: string; ate: string }) => void;
  cicloDia: number;
  dataMin?: string | null;
  dataMax?: string | null;
}) {
  const [aberto, setAberto] = useState(false);
  const [inicio, setInicio] = useState<string | null>(null); // 1º clique, aguardando o 2º
  const [sobre, setSobre] = useState<string | null>(null);
  const base = efetivo.ate || hoje();
  const [mes, setMes] = useState({ y: +base.slice(0, 4), m: +base.slice(5, 7) });
  const caixa = useRef<HTMLDivElement>(null);
  const t = hoje();
  const atalho = atalhoAtual(de, ate, cicloDia);
  const rotuloAtalho = ATALHOS.find((a) => a.v === atalho)?.rotulo;

  // ao abrir, mostra o mês do fim do período (e o anterior à esquerda)
  useEffect(() => {
    if (!aberto) return;
    const b = efetivo.ate || hoje();
    const r = somarMes(+b.slice(0, 4), +b.slice(5, 7), -1);
    setMes(window.innerWidth >= 720 ? r : { y: +b.slice(0, 4), m: +b.slice(5, 7) });
    setInicio(null);
    setSobre(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  // fecha ao clicar fora ou com Esc
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => caixa.current && !caixa.current.contains(e.target as Node) && setAberto(false);
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  // intervalo mostrado: o confirmado ou a pré-visualização do clique em andamento
  const [a, b] = useMemo(() => {
    if (inicio) {
      const fim = sobre ?? inicio;
      return inicio <= fim ? [inicio, fim] : [fim, inicio];
    }
    return [efetivo.de, efetivo.ate];
  }, [inicio, sobre, efetivo]);

  const clicar = (iso: string) => {
    if (!inicio) {
      setInicio(iso);
      setSobre(iso);
      return;
    }
    const [x, y] = inicio <= iso ? [inicio, iso] : [iso, inicio];
    onChange({ de: x, ate: y });
    setInicio(null);
    setAberto(false);
  };

  const mesesVisiveis = typeof window !== 'undefined' && window.innerWidth >= 720 ? [mes, somarMes(mes.y, mes.m, 1)] : [mes];

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        className={cn(
          'vg-segmento flex h-9 items-center gap-2 rounded-full pl-3 pr-2.5 text-[13px] font-medium transition-colors hover:text-fg',
          (de || ate) && 'ring-1 ring-brand/30',
        )}
      >
        <CalendarDays className="h-3.5 w-3.5 text-brand" aria-hidden />
        <span className="tabular whitespace-nowrap text-[var(--vg-ink)]">
          {fmtD(efetivo.de)} <span className="text-muted">–</span> {fmtD(efetivo.ate)}
        </span>
        {rotuloAtalho && atalho !== 'personalizado' && <span className="hidden rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand sm:inline">{rotuloAtalho}</span>}
        <ChevronDown className={cn('h-3.5 w-3.5 text-muted transition-transform', aberto && 'rotate-180')} aria-hidden />
      </button>

      <AnimatePresence>
        {aberto && (
          <motion.div
            role="dialog"
            aria-label="Escolher período"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            className="vg-modal absolute left-0 top-[calc(100%+8px)] z-50 flex max-w-[calc(100vw-24px)] origin-top-left flex-col overflow-hidden rounded-[22px] border border-line bg-card shadow-pop sm:flex-row"
          >
            {/* atalhos */}
            <div className="flex gap-1 overflow-x-auto border-b border-line p-2 sm:w-[168px] sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r">
              <p className="hidden px-2.5 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-brand sm:block">Atalhos</p>
              {ATALHOS.map((x) => (
                <button
                  key={x.v}
                  type="button"
                  onClick={() => {
                    const r = faixaAtalho(x.v as Atalho, cicloDia);
                    if (r) onChange(r);
                    setAberto(false);
                  }}
                  className={cn(
                    'shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-left text-[12.5px] font-medium transition-colors sm:rounded-xl',
                    atalho === x.v ? 'bg-brand text-white' : 'text-[var(--vg-ink)] hover:bg-fg/[0.06]',
                  )}
                >
                  {x.rotulo}
                </button>
              ))}
            </div>

            {/* calendário */}
            <div className="p-4">
              <div className="flex gap-6">
                {mesesVisiveis.map((mm, idx) => (
                  <div key={`${mm.y}-${mm.m}`} className="w-[252px]">
                    <div className="mb-2 flex h-8 items-center justify-between">
                      {idx === 0 ? (
                        <button type="button" onClick={() => setMes(somarMes(mes.y, mes.m, -1))} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-fg/[0.06] hover:text-fg" aria-label="Mês anterior">
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="w-8" />
                      )}
                      <p className="text-[13.5px] font-bold capitalize tracking-tight">
                        {MESES[mm.m - 1]} <span className="font-semibold text-muted">{mm.y}</span>
                      </p>
                      {idx === mesesVisiveis.length - 1 ? (
                        <button type="button" onClick={() => setMes(somarMes(mes.y, mes.m, 1))} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-fg/[0.06] hover:text-fg" aria-label="Próximo mês">
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="w-8" />
                      )}
                    </div>
                    <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted">
                      {SEMANA.map((d, i) => (
                        <span key={i} className="py-1">{d}</span>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-y-1" onMouseLeave={() => inicio && setSobre(inicio)}>
                      {diasDoMes(mm.y, mm.m).map((iso, i) => {
                        if (!iso) return <span key={i} />;
                        const dentro = iso >= a && iso <= b;
                        const ponta = iso === a || iso === b;
                        const semDados = (dataMin && iso < dataMin) || (dataMax && iso > dataMax);
                        const col = i % 7;
                        return (
                          <div
                            key={iso}
                            className={cn(
                              'relative flex h-9 items-center justify-center',
                              dentro && !(a === b) && 'bg-brand/[0.09]',
                              dentro && (iso === a || col === 0) && 'rounded-l-full',
                              dentro && (iso === b || col === 6) && 'rounded-r-full',
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => clicar(iso)}
                              onMouseEnter={() => inicio && setSobre(iso)}
                              aria-label={fmtD(iso)}
                              aria-pressed={ponta}
                              className={cn(
                                'tabular relative grid h-9 w-9 place-items-center rounded-full text-[13px] font-medium transition-[background-color,color,transform] duration-150 active:scale-90',
                                ponta ? 'bg-brand font-bold text-white shadow-[0_6px_16px_-6px_rgb(var(--brand)/0.7)]' : dentro ? 'text-[var(--vg-ink)] hover:bg-brand/15' : 'text-[var(--vg-ink)] hover:bg-fg/[0.07]',
                                semDados && !ponta && 'text-muted/60',
                                iso === t && !ponta && 'ring-1 ring-inset ring-brand/60',
                              )}
                            >
                              {+iso.slice(8, 10)}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-[12px]">
                <span className="text-muted">{inicio ? 'Agora escolha a data final.' : 'Clique no primeiro e no último dia.'}</span>
                <span className="flex gap-1">
                  <button type="button" className="rounded-full px-3 py-1.5 font-semibold text-muted hover:bg-fg/[0.06] hover:text-fg" onClick={() => { onChange({ de: '', ate: '' }); setAberto(false); }}>
                    Todo o histórico
                  </button>
                  <button type="button" className="rounded-full px-3 py-1.5 font-semibold text-brand hover:bg-brand/10" onClick={() => { onChange({ de: t, ate: t }); setAberto(false); }}>
                    Hoje
                  </button>
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
