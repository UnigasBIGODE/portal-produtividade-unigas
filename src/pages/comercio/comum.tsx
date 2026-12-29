import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Layers, Map as Mapa, MapPin, RotateCcw, Search, Store, Upload } from 'lucide-react';
import { useCom } from '@/context/ComercioContext';
import { mensagemErro } from '@/lib/api';
import type { PerfilHab } from '@/lib/types';
import { norm } from '@/lib/habitado/importar';
import { ETAPAS_COM, ROTULO_TIPO_COM, type TipoCom } from '@/lib/comercio/tipos';
import type { ObraCalc } from '@/lib/comercio/calculos';
import { ROTULO_PERFIL_HAB } from '@/components/layout/AppLayout';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Pills, Select, Skeleton } from '@/components/ui';
import { ChipDias } from '@/pages/habitado/comum';

const CLS = 'h-9 w-auto max-w-[280px] flex-1 sm:flex-none rounded-full pl-3 text-[13px]';

export function VerComoCom() {
  const { verComo, setVerComo, bruto, podeSimular } = useCom();
  if (!podeSimular) return null;
  const siglas = [...new Set((bruto?.portal ?? []).map((p) => p.equipe).filter(Boolean))].sort();
  return (
    <Select
      value={verComo ? `${verComo.perfil}|${verComo.sigla}` : ''}
      icone={<Eye className="h-4 w-4" />}
      ativo={!!verComo}
      onChange={(e) => {
        const [p, s] = e.target.value.split('|');
        setVerComo(p ? { perfil: p as PerfilHab, sigla: s ?? '' } : null);
      }}
      className={`${CLS} min-w-[230px]`}
    >
      <option value="">Ver como: eu mesmo</option>
      {(['COORDENACAO', 'SUPERVISOR', 'ADMINISTRATIVO', 'LIGACAO'] as PerfilHab[]).map((p) => <option key={p} value={`${p}|`}>Ver como: {ROTULO_PERFIL_HAB[p]}</option>)}
      {siglas.map((s) => <option key={s} value={`ENCARREGADO|${s}`}>Ver como: Encarregado ({s})</option>)}
    </Select>
  );
}

export function AvisoSimulacaoCom() {
  const { simulando, perfil, verComo } = useCom();
  if (!simulando || !perfil) return null;
  return (
    <div className="no-print mb-4 flex items-center gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-[13px] text-fg">
      <Eye className="h-4 w-4 text-warning" /> Simulando o perfil <b>{ROTULO_PERFIL_HAB[perfil]}</b>{verComo?.sigla ? ` (${verComo.sigla})` : ''}. O servidor continua conferindo o seu perfil real nas gravações.
    </div>
  );
}

export function EstadoCom({ children }: { children: ReactNode }) {
  const { carregando, erro, dados, recarregar, perfil, bruto } = useCom();
  if (carregando) return <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-72" /></div>;
  if (erro && !dados) return <Card><ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} /></Card>;
  if (!dados?.obras.length)
    return (
      <Card>
        <EmptyState
          icon={<Store className="h-6 w-6" />}
          title={perfil === 'ENCARREGADO' && bruto?.importacao ? 'Nenhuma obra na sua equipe' : 'Nenhum processo carregado ainda'}
          description={perfil === 'ENCARREGADO' && bruto?.importacao ? 'Peça ao supervisor para colocar a sua sigla no campo Equipe da obra.' : 'A carga vem da planilha "Carteira Porto – Unigás".'}
          action={perfil === 'ADMIN' ? <Link to="/comercio/importar"><Button variant="brand"><Upload className="h-4 w-4" /> Importar Carteira</Button></Link> : undefined}
        />
      </Card>
    );
  return <>{children}</>;
}

/** INTERIOR → Interior; RMSP explicada por extenso. */
export const rotuloRegiao = (r: string) => (r === 'RMSP' ? 'Grande São Paulo (RMSP)' : r.charAt(0) + r.slice(1).toLowerCase());

type Ver = 'abertas' | 'ligadas' | 'todas';
/** Filtros das telas de Obras e Etapas. As ligadas começam ocultas. */
export function useFiltrosCom() {
  const { obras } = useCom();
  const [ver, setVer] = useState<Ver>('abertas');
  const [busca, setBusca] = useState('');
  const [etapa, setEtapa] = useState('');
  const [tipo, setTipo] = useState('');
  const [cidade, setCidade] = useState('');
  const [regiao, setRegiao] = useState('');
  // só há o que filtrar quando mais de uma região foi importada
  const regioes = useMemo(() => [...new Set(obras.map((x) => x.o.regiao).filter(Boolean))].sort(), [obras]);
  const reg = regioes.includes(regiao) ? regiao : '';
  const base = useMemo(() => (reg ? obras.filter((x) => x.o.regiao === reg) : obras), [obras, reg]);
  const cont = useMemo(() => ({ abertas: base.filter((x) => !x.ligada).length, ligadas: base.filter((x) => x.ligada).length }), [base]);
  const cidades = useMemo(() => [...new Set(base.map((x) => x.o.cidade).filter(Boolean))].sort(), [base]);
  const linhas = useMemo<ObraCalc[]>(() => {
    const t = norm(busca);
    return base.filter((x) => {
      if (ver === 'abertas' ? x.ligada : ver === 'ligadas' ? !x.ligada : false) return false;
      if (etapa && (etapa === 'FORA' ? !x.fora : etapa === '?' ? !!x.trad : x.atual !== etapa)) return false;
      if (tipo && (tipo === '?' ? x.tipo !== '' : x.tipo !== tipo)) return false;
      if (cidade && x.o.cidade !== cidade) return false;
      return !t || norm(`${x.o.id} ${x.o.cliente} ${x.o.endereco} ${x.o.numero} ${x.o.notaControle} ${x.o.or} ${x.o.infra}`).includes(t);
    });
  }, [base, ver, busca, etapa, tipo, cidade]);
  const algum = busca || etapa || tipo || cidade || reg;
  const barra = (
    <div className="no-print mb-6 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Pills value={ver} onChange={setVer} itens={[{ value: 'abertas', label: 'Em aberto', count: cont.abertas }, { value: 'ligadas', label: 'Já ligadas', count: cont.ligadas }, { value: 'todas', label: 'Todas', count: base.length }]} />
        <div className="relative min-w-[260px] flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Endereço, Processo ID ou cliente" className="h-10 rounded-full pl-9 text-[14px]" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={etapa} onChange={(e) => setEtapa(e.target.value)} icone={<Layers className="h-4 w-4" />} ativo={!!etapa} className={`${CLS} min-w-[210px]`}>
          <option value="">Todas as etapas</option>
          {ETAPAS_COM.filter((e) => e.k !== 'CONTRATO').map((e) => <option key={e.k} value={e.k}>{e.falta}</option>)}
          <option value="FORA">Em tratativa</option>
          <option value="?">Código a confirmar</option>
        </Select>
        <Select value={tipo} onChange={(e) => setTipo(e.target.value)} icone={<Store className="h-4 w-4" />} ativo={!!tipo} className={`${CLS} min-w-[170px]`}>
          <option value="">Todos os tipos</option>
          {(Object.keys(ROTULO_TIPO_COM) as TipoCom[]).map((t) => <option key={t || '?'} value={t || '?'}>{ROTULO_TIPO_COM[t]}</option>)}
        </Select>
        {regioes.length > 1 && (
          <Select value={reg} onChange={(e) => { setRegiao(e.target.value); setCidade(''); }} icone={<Mapa className="h-4 w-4" />} ativo={!!reg} className={`${CLS} min-w-[180px]`}>
            <option value="">Todas as regiões</option>
            {regioes.map((r) => <option key={r} value={r}>{rotuloRegiao(r)}</option>)}
          </Select>
        )}
        <Select value={cidade} onChange={(e) => setCidade(e.target.value)} icone={<MapPin className="h-4 w-4" />} ativo={!!cidade} className={`${CLS} min-w-[170px]`}>
          <option value="">Todas as cidades</option>
          {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        {algum && <Button variant="ghost" size="sm" onClick={() => { setBusca(''); setEtapa(''); setTipo(''); setCidade(''); setRegiao(''); }}><RotateCcw className="h-3.5 w-3.5" /> Limpar</Button>}
      </div>
    </div>
  );
  return { linhas, barra, ver };
}

/** Dias parada; "+" quando a contagem só começou na 1ª importação. */
export function DiasCom({ x }: { x: ObraCalc }) {
  if (!x.atual && !x.fora) return <span className="text-muted">—</span>;
  return (
    <span title={x.desdeImportacao ? 'Contado desde a 1ª importação no portal. Pode estar parada há mais tempo.' : undefined} className="inline-flex items-center gap-1">
      <ChipDias dias={x.dias} cor={x.cor} curto />{x.desdeImportacao && <span className="text-[13px] font-semibold text-muted" aria-label="ou mais">+</span>}
    </span>
  );
}
export const SeloSumiu = ({ x }: { x: ObraCalc }) => (x.o.sumiu ? <Badge tom="warning">fora da Carteira</Badge> : null);
