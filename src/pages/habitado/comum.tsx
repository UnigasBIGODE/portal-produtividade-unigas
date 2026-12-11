import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CalendarDays, Eye, FileDown, FileSpreadsheet, HardHat, Layers, MapPin, RotateCcw, Upload } from 'lucide-react';
import { useHab } from '@/context/HabitadoContext';
import { mensagemErro } from '@/lib/api';
import { exportarExcel } from '@/lib/exportar';
import type { PerfilHab } from '@/lib/types';
import { ENCARREGADOS, ROTULO_STATUS, STATUS_OBRA, TIPOLOGIAS, type StatusObra } from '@/lib/habitado/tipos';
import { TOM_COR, type Cor } from '@/lib/habitado/calculos';
import { ROTULO_PERFIL_HAB } from '@/components/layout/AppLayout';
import { Badge, Button, Card, EmptyState, ErrorState, Select, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils';

const CLS = 'h-9 w-auto max-w-[280px] flex-1 sm:flex-none rounded-full pl-3 text-[13px]';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const rotuloMes = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? `${MESES[Number(m.slice(5)) - 1]}/${m.slice(0, 4)}` : '—');

export function mesesDisponiveis(): string[] {
  const out: string[] = [];
  for (const a of [2026, 2027]) for (let m = 1; m <= 12; m++) out.push(`${a}-${String(m).padStart(2, '0')}`);
  return out;
}

const TOM_STATUS: Record<StatusObra, 'neutral' | 'info' | 'warning' | 'brand' | 'success'> = {
  PLANEJADA: 'neutral',
  AGUARDANDO_NOTA: 'warning',
  EM_INFRA: 'brand',
  LIGACAO: 'info',
  POS_OBRA: 'warning',
  ENCERRADA: 'success',
};
export const StatusBadge = ({ s }: { s: StatusObra }) => <Badge tom={TOM_STATUS[s]}>{ROTULO_STATUS[s]}</Badge>;

export function ChipDias({ dias, cor, curto }: { dias: number; cor: Cor; curto?: boolean }) {
  return (
    <Badge tom={TOM_COR[cor]} className="tabular">
      <span className={cn('h-1.5 w-1.5 rounded-full', cor === 'verde' ? 'bg-success' : cor === 'amarelo' ? 'bg-warning' : 'bg-danger')} />
      {dias} {curto ? 'd' : dias === 1 ? 'dia' : 'dias'}
    </Badge>
  );
}

/** "Ver como" — Administrador e Coordenação simulam os outros perfis. */
export function VerComo() {
  const { verComo, setVerComo, bruto, simulando, podeSimular } = useHab();
  if (!podeSimular) return null;
  const siglas = [...new Set((bruto?.obras ?? []).map((o) => o.enc).filter(Boolean))].sort();
  const v = verComo ? `${verComo.perfil}|${verComo.sigla}` : '';
  return (
    <Select
      value={v}
      icone={<Eye className="h-4 w-4" />}
      ativo={simulando}
      onChange={(e) => {
        const [p, s] = e.target.value.split('|');
        setVerComo(p ? { perfil: p as PerfilHab, sigla: s ?? '' } : null);
      }}
      className={`${CLS} min-w-[230px]`}
    >
      <option value="">Ver como: eu mesmo</option>
      {(['ADMIN', 'COORDENACAO', 'SUPERVISOR', 'ADMINISTRATIVO'] as PerfilHab[]).map((p) => (
        <option key={p} value={`${p}|`}>Ver como: {ROTULO_PERFIL_HAB[p]}</option>
      ))}
      {siglas.filter((s) => s !== 'JR').map((s) => (
        <option key={s} value={`ENCARREGADO|${s}`}>Ver como: Encarregado {ENCARREGADOS[s]?.nome ?? s} ({s})</option>
      ))}
      <option value="LIGACAO|JR">Ver como: Ligação (José Rafael)</option>
      <option value="INSTALADOR|">Ver como: Instalador</option>
    </Select>
  );
}

/** Filtros do Habitado: mês, região, encarregado, tipologia e status. */
export function FiltrosHabitado({ semMes, semStatus, extra }: { semMes?: boolean; semStatus?: boolean; extra?: ReactNode }) {
  const { f, setF, limpar, dados, perfil } = useHab();
  const siglas = [...new Set((dados?.obras ?? []).map((o) => o.enc))].sort();
  const algum = f.regiao || f.enc || f.tipologia || f.status;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!semMes && (
        <Select value={f.mes} onChange={(e) => setF({ mes: e.target.value })} icone={<CalendarDays className="h-4 w-4" />} className={`${CLS} min-w-[180px]`}>
          {mesesDisponiveis().map((m) => (
            <option key={m} value={m}>{rotuloMes(m)}</option>
          ))}
        </Select>
      )}
      <Select value={f.regiao} onChange={(e) => setF({ regiao: e.target.value as '' })} icone={<MapPin className="h-4 w-4" />} ativo={!!f.regiao} className={`${CLS} min-w-[150px]`}>
        <option value="">Interior e Vale</option>
        <option value="INTERIOR">Interior</option>
        <option value="VALE">Vale</option>
      </Select>
      {perfil !== 'ENCARREGADO' && (
        <Select value={f.enc} onChange={(e) => setF({ enc: e.target.value })} icone={<HardHat className="h-4 w-4" />} ativo={!!f.enc} className={`${CLS} min-w-[190px]`}>
          <option value="">Todos os encarregados</option>
          {siglas.map((s) => (
            <option key={s || 'x'} value={s}>{s ? `${ENCARREGADOS[s]?.nome ?? s} (${s})` : 'Sem encarregado'}</option>
          ))}
        </Select>
      )}
      <Select value={f.tipologia} onChange={(e) => setF({ tipologia: e.target.value })} icone={<Layers className="h-4 w-4" />} ativo={!!f.tipologia} className={`${CLS} min-w-[150px]`}>
        <option value="">Todas as tipologias</option>
        {TIPOLOGIAS.map((t) => (
          <option key={t} value={t}>{t}</option>
        ))}
      </Select>
      {!semStatus && (
        <Select value={f.status} onChange={(e) => setF({ status: e.target.value as '' })} icone={<Building2 className="h-4 w-4" />} ativo={!!f.status} className={`${CLS} min-w-[200px]`}>
          <option value="">Todos os status</option>
          {STATUS_OBRA.map((s) => (
            <option key={s.v} value={s.v}>{s.r}</option>
          ))}
        </Select>
      )}
      {algum && (
        <Button variant="ghost" size="sm" onClick={limpar}>
          <RotateCcw className="h-3.5 w-3.5" /> Limpar
        </Button>
      )}
      {extra}
    </div>
  );
}

export function BotoesExportar({ nome, abas }: { nome: string; abas: () => { nome: string; linhas: Record<string, unknown>[] }[] }) {
  return (
    <span className="no-print flex gap-2">
      <Button variant="secondary" size="sm" onClick={() => exportarExcel(abas(), `${nome}.xlsx`)}>
        <FileSpreadsheet className="h-4 w-4" /> Excel
      </Button>
      <Button variant="secondary" size="sm" onClick={() => window.print()}>
        <FileDown className="h-4 w-4" /> PDF
      </Button>
    </span>
  );
}

/** Carregando / erro / sem carga inicial. */
export function EstadoHab({ children }: { children: ReactNode }) {
  const { carregando, erro, dados, recarregar, perfil, bruto } = useHab();
  if (carregando)
    return (
      <div className="space-y-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-72" />
      </div>
    );
  if (erro && !dados)
    return (
      <Card>
        <ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} />
      </Card>
    );
  if (!bruto?.obras.length)
    return (
      <Card>
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title={perfil === 'ENCARREGADO' && bruto?.importacao ? 'Nenhuma obra sua no cronograma' : 'Nenhuma obra carregada ainda'}
          description={
            perfil === 'ENCARREGADO' && bruto?.importacao
              ? 'Confira com o administrador se a sua sigla no cadastro bate com a coluna ENC. do cronograma.'
              : 'A carga inicial vem do CRONOGRAMA LNC (e, se quiser, do Controle de Obras e da planilha de BMs).'
          }
          action={
            perfil === 'ADMIN' ? (
              <Link to="/habitado/importar">
                <Button variant="brand"><Upload className="h-4 w-4" /> Importar arquivos</Button>
              </Link>
            ) : undefined
          }
        />
      </Card>
    );
  return <>{children}</>;
}

export function AvisoSimulacao() {
  const { simulando, perfil, sigla } = useHab();
  if (!simulando || !perfil) return null;
  return (
    <div className="no-print mb-4 flex items-center gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-[13px] text-fg">
      <Eye className="h-4 w-4 text-warning" /> Simulando o perfil <b>{ROTULO_PERFIL_HAB[perfil]}</b>
      {sigla ? ` (${ENCARREGADOS[sigla]?.nome ?? sigla})` : ''} — o servidor continua conferindo o seu perfil real nas gravações.
    </div>
  );
}
