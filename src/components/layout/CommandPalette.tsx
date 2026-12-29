import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, CornerDownLeft, MapPin, Search, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { norm } from '@/lib/motor';
import { useHab } from '@/context/HabitadoContext';
import { ADMIN, ADMIN_CAS, ADMIN_COM, ADMIN_HAB, MENU, MENU_CAS, MENU_COM, MENU_HAB, filtrarPerfil } from './navegacao';

interface Item { id: string; rotulo: string; sub?: string; icone: typeof Search; ir: () => void }

/** Busca rápida (Ctrl+K): páginas, gasistas e municípios do período. */
export function CommandPalette({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const navigate = useNavigate();
  const { isAdmin, isSuper, temArea, perfilCom } = useAuth();
  const { perfil: perfilHab } = useHab();
  const { dados, setF } = useFiltros();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (aberto) {
      setQ('');
      setSel(0);
      setTimeout(() => campo.current?.focus(), 30);
    }
  }, [aberto]);

  const itens = useMemo<Item[]>(() => {
    const paginas = [...(temArea('PRODUTIVIDADE') ? [...MENU, ...(isAdmin ? ADMIN.filter((m) => m.to !== '/admin/usuarios' || isSuper) : [])] : []), ...(temArea('HABITADO') ? filtrarPerfil([...MENU_HAB, ...ADMIN_HAB], perfilHab) : []), ...(temArea('COMERCIO') ? filtrarPerfil([...MENU_COM, ...ADMIN_COM], perfilCom) : []), ...(temArea('CASAS') ? [...MENU_CAS, ...ADMIN_CAS] : [])].map((m) => ({ id: m.to, rotulo: m.label, sub: m.descricao, icone: m.icon, ir: () => navigate(m.to) }));
    const gs = new Set<string>(), cs = new Set<string>();
    dados?.notas.forEach((n) => { gs.add(n.g); cs.add(n.ci); });
    const gasistas = [...gs].map((g) => ({ id: 'g:' + g, rotulo: g, sub: 'Gasista · abrir no ranking', icone: User, ir: () => { setF({ g }); navigate('/gasistas'); } }));
    const cidades = [...cs].map((c) => ({ id: 'c:' + c, rotulo: c, sub: 'Município · filtrar no mapa', icone: MapPin, ir: () => { setF({ ci: c }); navigate('/mapa'); } }));
    const t = norm(q);
    const todos = [...paginas, ...gasistas, ...cidades];
    return (t ? todos.filter((i) => norm(i.rotulo + ' ' + (i.sub ?? '')).includes(t)) : paginas).slice(0, 12);
  }, [q, dados, isAdmin, isSuper, navigate, setF, temArea, perfilHab, perfilCom]);

  if (!aberto) return null;
  const executar = (i: Item | undefined) => { if (!i) return; i.ir(); fechar(); };
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Busca rápida">
      <motion.div className="absolute inset-0 bg-[#0B0B0D]/40 backdrop-blur-[3px]" onClick={fechar} initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
      <motion.div initial={{ opacity: 0, y: -12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 450, damping: 32 }} className="vg-modal relative w-full max-w-xl overflow-hidden rounded-[24px] border border-line bg-card shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 text-muted" />
          <input
            ref={campo}
            value={q}
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') fechar();
              else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(itens.length - 1, s + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === 'Enter') executar(itens[sel]);
            }}
            placeholder="Buscar página, gasista ou município…"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
          <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2">
          {itens.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nada encontrado.</li>}
          {itens.map((i, k) => {
            const Ic = i.icone;
            return (
              <li key={i.id}>
                <button onMouseEnter={() => setSel(k)} onClick={() => executar(i)} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', sel === k ? 'bg-elevated' : '')}>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/[0.08] text-brand"><Ic className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{i.rotulo}</span>
                    {i.sub && <span className="block truncate text-[12px] text-muted">{i.sub}</span>}
                  </span>
                  {sel === k ? <CornerDownLeft className="h-3.5 w-3.5 text-muted" /> : <ArrowRight className="h-3.5 w-3.5 text-muted/50" />}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-[11px] text-muted">
          <span>↑↓ navegar · Enter abrir</span>
          <span>Produtividade e Custos · Unigás</span>
        </div>
      </motion.div>
    </div>
  );
}
