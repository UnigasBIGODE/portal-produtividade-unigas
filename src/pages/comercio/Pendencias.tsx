import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTitulo } from '@/hooks/queries';
import { useCom } from '@/context/ComercioContext';
import { mensagemErro } from '@/lib/api';
import { fmtD } from '@/lib/datas';
import type { PendenciaCom, TipoPendenciaCom } from '@/lib/comercio/tipos';
import { ChartCard } from '@/components/ChartCard';
import { Aviso, Card, EmptyState, PageHeader, Pills } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { BotoesExportar } from '@/pages/habitado/comum';
import { AvisoSimulacaoCom, EstadoCom } from './comum';
import { ObraDetalheCom } from './ObraDetalhe';

const ROT: Record<TipoPendenciaCom, string> = { TIPO: 'Tipo da obra', DATA: 'Datas em dúvida', REPETIDO: 'Processo repetido', SEM_ID: 'Sem Processo ID', CAMPO: 'Campo fora do padrão' };

export default function PendenciasCom() {
  useTitulo('A confirmar · Comércio');
  const { dados, obras, pode, resolverPendencia } = useCom();
  const toast = useToast();
  const [ver, setVer] = useState<'abertas' | 'todas'>('abertas');
  const [obra, setObra] = useState<string | null>(null);
  // tipo já definido no portal = resolvida sozinha
  const comTipo = new Set(obras.filter((x) => x.tipo).map((x) => x.o.id));
  const todas = (dados?.pendencias ?? []).map((p) => (p.tipo === 'TIPO' && p.o && comTipo.has(p.o) ? { ...p, resolvida: true } : p));
  const lista = todas.filter((p) => ver === 'todas' || !p.resolvida);
  const tipos = [...new Set(lista.map((p) => p.tipo))];
  const semCodigo = obras.filter((x) => !x.trad);
  const fora = obras.filter((x) => x.o.sumiu);
  const alternar = async (p: PendenciaCom) => {
    try { await resolverPendencia(p.texto, !p.resolvida); } catch (e) { toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) }); }
  };
  return (
    <>
      <AvisoSimulacaoCom />
      <PageHeader eyebrow="Comércio · Administração" title="A confirmar" subtitle="O que a importação não conseguiu interpretar. Nada foi inventado." actions={<BotoesExportar nome="comercio-a-confirmar" abas={() => [{ nome: 'A confirmar', linhas: lista.map((p) => ({ Tipo: ROT[p.tipo], 'Processo ID': p.o ?? '', Descrição: p.texto, Detalhe: p.detalhe ?? '', Resolvida: p.resolvida ? 'sim' : '' })) }]} />} />
      <EstadoCom>
        {!!semCodigo.length && <Aviso tom="warning" className="mb-4">{semCodigo.length} processo(s) com código da Comgás sem etapa definida. {pode('importar') && <Link to="/comercio/codigos" className="font-semibold underline">Definir em Códigos da Comgás</Link>}</Aviso>}
        <Pills value={ver} onChange={setVer} itens={[{ value: 'abertas', label: 'Em aberto', count: todas.filter((p) => !p.resolvida).length }, { value: 'todas', label: 'Todas', count: todas.length }]} className="mb-4" />
        <div className="space-y-6">
          {!lista.length && !fora.length && <Card><EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title="Nada a confirmar" /></Card>}
          {!!fora.length && (
            <ChartCard title={`Fora da Carteira (${fora.length})`} description="Estavam na planilha e deixaram de aparecer.">
              <ul className="divide-y divide-line">{fora.map((x) => <li key={x.o.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]"><span>{x.o.id} · {x.o.cliente} <span className="text-muted">desde {fmtD(x.o.sumiu)}</span></span><button className="font-semibold text-brand hover:underline" onClick={() => setObra(x.o.id)}>Abrir obra</button></li>)}</ul>
            </ChartCard>
          )}
          {tipos.map((t) => (
            <ChartCard key={t} title={`${ROT[t]} (${lista.filter((p) => p.tipo === t).length})`}>
              <ul className="divide-y divide-line">
                {lista.filter((p) => p.tipo === t).map((p) => (
                  <li key={p.texto} className="flex items-start gap-3 py-2.5">
                    <input type="checkbox" className="mt-1 h-5 w-5 accent-[#E30613]" checked={!!p.resolvida} onChange={() => alternar(p)} aria-label={`Resolvida: ${p.texto}`} />
                    <div className={`min-w-0 flex-1 text-[14px] ${p.resolvida ? 'text-muted line-through' : ''}`}>{p.texto}{p.detalhe && <span className="block text-[12.5px] text-muted">{p.detalhe}</span>}</div>
                    {p.o && obras.some((x) => x.o.id === p.o) && <button className="shrink-0 text-[13px] font-semibold text-brand hover:underline" onClick={() => setObra(p.o!)}>Abrir obra</button>}
                  </li>
                ))}
              </ul>
            </ChartCard>
          ))}
        </div>
      </EstadoCom>
      <ObraDetalheCom id={obra} fechar={() => setObra(null)} />
    </>
  );
}
