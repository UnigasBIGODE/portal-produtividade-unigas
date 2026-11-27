import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, CalendarRange, Layers, ListFilter, MapPin, Search, Users, X, AlertTriangle, CircleCheck } from 'lucide-react';
import { Button, Select } from './ui';
import { useFiltros } from '@/context/FiltrosContext';
import { useAuth } from '@/context/AuthContext';
import { ATALHOS, atalhoAtual, faixaAtalho, fmtD, type Atalho } from '@/lib/datas';
import { cn } from '@/lib/utils';
import { useDebounce } from '@/hooks/queries';
import { useEffect } from 'react';

/** Barra de filtros global: vale para todas as telas e fica salva no navegador. */
export function FiltrosGlobais({ className }: { className?: string }) {
  const { f, setF, limpar, w, encurtado, dados } = useFiltros();
  const { usuario, config } = useAuth();
  const dia = config?.cicloDia ?? 16;
  const [busca, setBusca] = useState(f.q);
  const q = useDebounce(busca, 250);
  useEffect(() => {
    if (q !== f.q) setF({ q });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  useEffect(() => setBusca(f.q), [f.q]);

  const { segs, cids } = useMemo(() => {
    const s = new Set<string>(), c = new Set<string>();
    dados?.notas.forEach((n) => {
      s.add(n.sg);
      c.add(n.ci);
    });
    const o = (x: Set<string>) => [...x].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return { segs: o(s), cids: o(c) };
  }, [dados]);

  const atalho = atalhoAtual(f.de, f.ate, dia);
  const cls = 'h-9 w-auto min-w-[140px] max-w-[240px] flex-1 sm:flex-none rounded-full pl-3 text-[13px]';
  const ic = 'h-3.5 w-3.5';
  const ativos = (f.c !== 'all' ? 1 : 0) + (f.s !== 'all' ? 1 : 0) + (f.sg !== 'all' ? 1 : 0) + (f.ci !== 'all' ? 1 : 0) + (f.q ? 1 : 0) + (f.g ? 1 : 0) + (f.t ? 1 : 0);
  const varios = (usuario?.contratos.length ?? 0) > 1;
  const campoData = 'h-9 rounded-full border border-[var(--vg-rim)] bg-[var(--vg-raised)] px-3 text-[13px] font-medium text-fg shadow-[inset_0_1px_0_var(--vg-gloss)] outline-none transition focus:border-brand/50 focus:ring-2 focus:ring-brand/20 dark:[color-scheme:dark]';

  return (
    <div className={cn('space-y-2.5', className)} aria-label="Filtros">
      <div className="flex flex-wrap items-center gap-2">
        <div className="vg-segmento flex items-center gap-1.5 rounded-full py-0.5 pl-3 pr-1">
          <CalendarDays className="h-3.5 w-3.5 text-muted" aria-hidden />
          <label className="sr-only" htmlFor="f-de">De</label>
          <input id="f-de" type="date" className={campoData} value={f.de || w.de} max={f.ate || undefined} onChange={(e) => setF({ de: e.target.value })} />
          <span className="text-[12px] text-muted">até</span>
          <label className="sr-only" htmlFor="f-ate">Até</label>
          <input id="f-ate" type="date" className={campoData} value={f.ate || w.ate} min={f.de || undefined} onChange={(e) => setF({ ate: e.target.value })} />
        </div>
        <Select className={cls} value={atalho} onChange={(e) => { const r = faixaAtalho(e.target.value as Atalho, dia); if (r) setF(r); }} ativo={atalho !== 'tudo'} icone={<CalendarRange className={ic} />} aria-label="Atalho de período">
          {atalho === 'personalizado' && <option value="personalizado">Período personalizado</option>}
          {ATALHOS.map((a) => (
            <option key={a.v} value={a.v}>{a.v === 'ciclo' || a.v === 'cicloant' ? `${a.rotulo} (${dia} a ${dia - 1 || 'fim'})` : a.rotulo}</option>
          ))}
        </Select>
        {varios && (
          <Select className={cls} value={f.c} onChange={(e) => setF({ c: e.target.value as typeof f.c })} ativo={f.c !== 'all'} icone={<Users className={ic} />} aria-label="Contrato">
            <option value="all">INTERIOR e VALE</option>
            <option value="INTERIOR">INTERIOR</option>
            <option value="VALE">VALE</option>
          </Select>
        )}
        <Select className={cls} value={f.s} onChange={(e) => setF({ s: e.target.value as typeof f.s })} ativo={f.s !== 'all'} icone={f.s === 'NEXEC' ? <AlertTriangle className={ic} /> : <CircleCheck className={ic} />} aria-label="Status da ordem">
          <option value="all">EXEC e NEXEC</option>
          <option value="EXEC">Só EXEC</option>
          <option value="NEXEC">Só NEXEC</option>
        </Select>
        <Select className={cls} value={f.sg} onChange={(e) => setF({ sg: e.target.value })} ativo={f.sg !== 'all'} icone={<Layers className={ic} />} aria-label="Seguimento">
          <option value="all">Todos os seguimentos</option>
          {segs.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select className={cls} value={f.ci} onChange={(e) => setF({ ci: e.target.value })} ativo={f.ci !== 'all'} icone={<MapPin className={ic} />} aria-label="Município">
          <option value="all">Todos os municípios</option>
          {cids.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <label className="vg-segmento flex h-9 min-w-[200px] flex-1 items-center gap-2 rounded-full px-3 sm:max-w-[300px]">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Gasista, serviço, cidade, motivo…" className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted" aria-label="Busca livre" />
          {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca" className="text-muted hover:text-fg"><X className="h-3.5 w-3.5" /></button>}
        </label>
        <AnimatePresence>
          {ativos > 0 && (
            <motion.div initial={{ opacity: 0, scale: 0.8, x: -8 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
              <Button variant="ghost" size="sm" className="h-9 rounded-full text-brand hover:bg-brand/10 hover:text-brand" onClick={() => { limpar(); setBusca(''); }}>
                <X className="h-3.5 w-3.5" /> Limpar
                <span className="tabular grid h-5 min-w-[20px] place-items-center rounded-full bg-brand px-1 text-[11px] font-semibold text-white">{ativos}</span>
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--vg-muted)]">
        <ListFilter className="h-3.5 w-3.5" aria-hidden />
        <span>
          Período analisado: <b className="text-[var(--vg-ink)]">{fmtD(w.de)} a {fmtD(w.ate)}</b> ({w.dias.toLocaleString('pt-BR')} {w.dias === 1 ? 'dia' : 'dias'})
        </span>
        {config?.dataMin && <span className="hidden md:inline">· dados de {fmtD(config.dataMin)} a {fmtD(config.dataMax)}</span>}
        {encurtado && <span className="font-semibold text-warning">· limitado aos últimos 400 dias do intervalo</span>}
        {f.g && <Chip rotulo="Gasista" valor={f.g} limpar={() => setF({ g: null })} />}
        {f.t && <Chip rotulo="Tipo" valor={f.t} limpar={() => setF({ t: null })} />}
      </div>
    </div>
  );
}

function Chip({ rotulo, valor, limpar }: { rotulo: string; valor: string; limpar: () => void }) {
  return (
    <motion.span initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/[0.07] py-0.5 pl-2.5 pr-1 text-[12px] font-medium text-brand">
      {rotulo}: <b className="font-semibold">{valor}</b>
      <button onClick={limpar} className="grid h-5 w-5 place-items-center rounded-full hover:bg-brand/15" aria-label={`Remover filtro ${rotulo}`}>
        <X className="h-3 w-3" />
      </button>
    </motion.span>
  );
}
