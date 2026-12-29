import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { mensagemErro } from '@/lib/api';
import type { AlertaCas } from '@/lib/casas/calculos';
import type { PendenciaCas } from '@/lib/casas/tipos';
import { ChartCard } from '@/components/ChartCard';
import { Card, EmptyState, PageHeader } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { BotoesExportar } from '@/pages/habitado/comum';
import { useCas } from './useCas';
import { DetalheNota, EstadoCas } from './comum';

const ALERTAS: Record<AlertaCas['tipo'], { t: string; d: string }> = {
  ID: { t: 'ID diferente', d: 'O ID da planilha de medição não é o que está no SAP ou no GESC.' },
  LECOM: { t: 'Lecom que não bate', d: 'O controle de Lecom e as planilhas de medição têm números diferentes.' },
  REPETIDO: { t: 'Serviço repetido na mesma nota', d: 'Pode estar certo ou ser digitação dobrada.' },
};

export default function PendenciasCas() {
  useTitulo('A confirmar · Casas/Ramal');
  const cas = useCas();
  const toast = useToast();
  const [nota, setNota] = useState<string | null>(null);
  const alertas = cas.calc?.alertas ?? [];
  const pend = cas.dados?.pendencias ?? [];
  const chaveDe = (n?: string, serv?: string) => cas.calc?.unidades.find((u) => u.n.nota === n && (!serv || u.serv === serv))?.k ?? null;
  const Abrir = ({ n, serv }: { n?: string; serv?: string }) => { const k = chaveDe(n, serv); return k ? <button className="shrink-0 text-[13px] font-semibold text-brand hover:underline" onClick={() => setNota(k)}>Abrir nota</button> : null; };
  const alternar = async (p: PendenciaCas) => { try { await cas.resolver(p.texto, !p.resolvida); } catch (e) { toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) }); } };
  return (
    <>
      <PageHeader eyebrow="Casas/Ramal" title="A confirmar" subtitle="O que as planilhas não deixam claro. O portal não corrige sozinho: mostra para vocês decidirem." actions={<BotoesExportar nome="casas-ramal-a-confirmar" abas={() => [{ nome: 'A confirmar', linhas: [...alertas.map((a) => ({ Tipo: ALERTAS[a.tipo].t, Nota: a.nota ?? '', Lecom: a.lecom ?? '', Descrição: a.texto, Detalhe: a.detalhe })), ...pend.map((p) => ({ Tipo: 'Importação', Nota: p.nota ?? '', Lecom: '', Descrição: p.texto, Detalhe: p.detalhe ?? '' }))] }]} />} />
      <EstadoCas cas={cas}>
        <div className="space-y-6">
          {!alertas.length && !pend.length && <Card><EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title="Nada a confirmar" /></Card>}
          {(Object.keys(ALERTAS) as AlertaCas['tipo'][]).map((t) => {
            const l = alertas.filter((a) => a.tipo === t);
            return !l.length ? null : (
              <ChartCard key={t} title={`${ALERTAS[t].t} (${l.length})`} description={ALERTAS[t].d}>
                <ul className="max-h-[420px] divide-y divide-line overflow-auto">{l.map((a) => <li key={a.texto} className="flex items-start justify-between gap-3 py-2.5 text-[14px]"><span className="min-w-0">{a.texto}<span className="block text-[12.5px] text-muted">{a.detalhe}</span></span><Abrir n={a.nota} serv={t === 'ID' ? 'RAMAL' : undefined} /></li>)}</ul>
              </ChartCard>
            );
          })}
          {!!pend.length && (
            <ChartCard title={`Da importação (${pend.filter((p) => !p.resolvida).length} em aberto)`}>
              <ul className="divide-y divide-line">{pend.map((p) => <li key={p.texto} className="flex items-start gap-3 py-2.5"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#E30613]" checked={!!p.resolvida} onChange={() => alternar(p)} aria-label={`Resolvida: ${p.texto}`} /><span className={`min-w-0 flex-1 text-[14px] ${p.resolvida ? 'text-muted line-through' : ''}`}>{p.texto}{p.detalhe && <span className="block text-[12.5px] text-muted">{p.detalhe}</span>}</span><Abrir n={p.nota} /></li>)}</ul>
            </ChartCard>
          )}
        </div>
      </EstadoCas>
      <DetalheNota cas={cas} k={nota} fechar={() => setNota(null)} />
    </>
  );
}
