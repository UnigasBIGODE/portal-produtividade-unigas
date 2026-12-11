import { useMemo, useState } from 'react';
import { PlugZap, Save, Target } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { mensagemErro } from '@/lib/api';
import { fmtD } from '@/lib/datas';
import { fmtInt, fmtP } from '@/lib/utils';
import { MOTIVOS_NAO_LIGACAO, type Obra } from '@/lib/habitado/tipos';
import { ligacoesPorMes, nomeMeta, nomeObra } from '@/lib/habitado/calculos';
import { ehNumero } from '@/lib/habitado/importar';
import { KpiCard } from '@/components/KpiCard';
import { ChartCard } from '@/components/ChartCard';
import { Button, Input, PageHeader, Select } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacao, BotoesExportar, EstadoHab, FiltrosHabitado, VerComo, rotuloMes } from './comum';
import { useAcoesHab } from './acoes';

interface Linha {
  o: Obra;
  d: string;
  programado: number;
}

function LinhaLigacao({ l }: { l: Linha }) {
  const { ix, pode, dados } = useHab();
  const apto = dados?.aptos?.find((a) => a.o === l.o.id);
  const acoes = useAcoesHab();
  const toast = useToast();
  const lanc = ix?.ligacoes.get(l.o.id)?.find((x) => x.d === l.d);
  const [real, setReal] = useState(lanc ? String(lanc.realizado) : '');
  const [mot, setMot] = useState<Record<string, number>>((lanc?.motivos as Record<string, number>) ?? {});
  const [obs, setObs] = useState(lanc?.obs ?? '');
  const [salvando, setSalvando] = useState(false);
  const r = real === '' ? null : Number(real);
  const faltam = r === null ? 0 : Math.max(0, l.programado - r - Object.values(mot).reduce((a, b) => a + (b || 0), 0));
  const salvar = async () => {
    setSalvando(true);
    try {
      await acoes.salvarLigacao({ o: l.o.id, d: l.d, programado: l.programado, realizado: r ?? 0, motivos: mot, obs });
      toast({ tipo: 'sucesso', titulo: 'Ligações lançadas', descricao: `${nomeObra(l.o)} · ${fmtD(l.d)}` });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  };
  const nao = r !== null && r < l.programado;
  return (
    <div className="grid items-start gap-2 border-b border-line py-3 last:border-0 lg:grid-cols-[110px_minmax(0,1.3fr)_90px_110px_minmax(0,2fr)_auto]">
      <span className="text-[13px] font-semibold tabular">{fmtD(l.d)}</span>
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] font-semibold">{nomeObra(l.o)}</span>
        <span className="block text-[12px] text-muted">{l.o.municipio} · enc. {l.o.enc || '—'}{lanc ? ` · lançado por ${lanc.por}` : ''}</span>
        {apto && <span className="block text-[11.5px] text-info">Adequações: {apto.feitas}/{apto.unidades} feitas · {apto.ausencia} com ausência (registradas por apartamento)</span>}
      </span>
      <span className="text-[13px]"><span className="text-muted lg:hidden">Programado: </span><b>{l.programado}</b></span>
      <Input type="number" min={0} value={real} onChange={(e) => setReal(e.target.value)} placeholder="Realizado" disabled={!pode('ligacao')} aria-label="Realizado" />
      <div className="min-w-0">
        {nao && (
          <div className="flex flex-wrap gap-1.5">
            {MOTIVOS_NAO_LIGACAO.map((m) => (
              <label key={m} className="flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[12px]">
                {m}
                <input type="number" min={0} className="w-10 bg-transparent text-right outline-none" value={mot[m] ?? ''} onChange={(e) => setMot({ ...mot, [m]: Number(e.target.value) || 0 })} disabled={!pode('ligacao')} />
              </label>
            ))}
            {(mot.Outro ?? 0) > 0 && <Input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Descreva o motivo" className="h-8" />}
            {faltam > 0 && <span className="text-[12px] text-danger">Falta o motivo de {faltam}</span>}
          </div>
        )}
      </div>
      {pode('ligacao') && (
        <Button size="sm" variant={real !== '' ? 'brand' : 'ghost'} disabled={real === '' || faltam > 0} loading={salvando} onClick={salvar} aria-label="Salvar">
          <Save className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}

export default function LigacaoHab() {
  useTitulo('Ligação · Habitado');
  const { dados, ix, obras, f, hoje } = useHab();
  const [extra, setExtra] = useState<{ o: string; d: string }>({ o: '', d: hoje });
  const [extras, setExtras] = useState<Linha[]>([]);
  const ids = useMemo(() => new Set(obras.map((o) => o.id)), [obras]);
  const linhas = useMemo(() => {
    if (!dados || !ix) return [];
    const prog = dados.dias.filter((d) => ids.has(d.o) && d.d.startsWith(f.mes) && ehNumero(d.c)).map((d) => ({ o: ix.obra.get(d.o)!, d: d.d, programado: Number(d.c) }));
    const ja = new Set(prog.map((p) => p.o.id + p.d));
    const lancadas = dados.ligacoes.filter((l) => ids.has(l.o) && l.d.startsWith(f.mes) && !ja.has(l.o + l.d)).map((l) => ({ o: ix.obra.get(l.o)!, d: l.d, programado: l.programado }));
    return [...prog, ...lancadas, ...extras.filter((x) => x.d.startsWith(f.mes) && !ja.has(x.o.id + x.d))].sort((a, b) => a.d.localeCompare(b.d) || nomeObra(a.o).localeCompare(nomeObra(b.o)));
  }, [dados, ix, ids, f.mes, extras]);
  const mes = dados && ix ? ligacoesPorMes(dados.metas, dados.dias.filter((d) => ids.has(d.o)), dados.ligacoes.filter((l) => ids.has(l.o)), ix.obra, f.regiao ? [f.regiao] : ['INTERIOR', 'VALE'], Number(f.mes.slice(0, 4))).find((x) => x.mes === f.mes) : undefined;
  const lancado = dados?.ligacoes.filter((l) => ids.has(l.o) && l.d.startsWith(f.mes)).reduce((a, l) => a + l.realizado, 0) ?? 0;

  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Ligação"
        title="Programação de ligações"
        subtitle="Programado vem do cronograma (número na célula do dia). Lance o realizado; o que não ligou exige o motivo."
        actions={
          <>
            <VerComo />
            <BotoesExportar nome={`habitado-ligacoes-${f.mes}`} abas={() => [{ nome: 'Ligações', linhas: linhas.map((l) => { const x = ix?.ligacoes.get(l.o.id)?.find((y) => y.d === l.d); return { Data: l.d, Obra: nomeObra(l.o), Município: l.o.municipio, Programado: l.programado, Realizado: x?.realizado ?? '', ...Object.fromEntries(MOTIVOS_NAO_LIGACAO.map((m) => [m, x?.motivos[m] ?? ''])), Observação: x?.obs ?? '' }; }) }]} />
          </>
        }
      />
      <EstadoHab>
        <div className="no-print mb-6">
          <FiltrosHabitado semStatus />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <KpiCard vidro indice={0} label={`Programado nas células · ${rotuloMes(f.mes)}`} numero={mes?.programado ?? 0} icon={<PlugZap className="h-4 w-4" />} hint={`${linhas.length} dias × obra · números com apóstrofo ficam fora (a confirmar)`} />
          <KpiCard vidro indice={1} label="Realizado lançado no portal" numero={lancado} icon={<Save className="h-4 w-4" />} hint={mes?.programado ? `${fmtP((lancado / mes.programado) * 100)} do programado` : undefined} />
          <KpiCard vidro indice={2} label="Programado (cronograma) × meta" numero={mes?.progCrono ?? null} icon={<Target className="h-4 w-4" />} hint={mes?.bp ? `${nomeMeta(mes.rotuloMeta)} ${fmtInt(mes.bp)} · meta Unigás ${fmtInt(mes.meta)} (+15%) · número ao lado do BP no cronograma` : 'Sem meta no cronograma para o mês'} />
        </div>
        <ChartCard className="mt-6" title={`Ligações de ${rotuloMes(f.mes)}`} description="Uma linha por obra e dia programado">
          {linhas.length ? linhas.map((l) => <LinhaLigacao key={l.o.id + l.d} l={l} />) : <p className="py-8 text-center text-[13px] text-muted">Nada programado no cronograma para este mês.</p>}
          <div className="no-print mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
            <span className="text-[12.5px] text-muted">Ligação fora da programação:</span>
            <Select value={extra.o} onChange={(e) => setExtra({ ...extra, o: e.target.value })} className="w-auto min-w-[260px] max-w-[360px]">
              <option value="">Escolha a obra</option>
              {[...obras].sort((a, b) => nomeObra(a).localeCompare(nomeObra(b))).map((o) => <option key={o.id} value={o.id}>{nomeObra(o)}</option>)}
            </Select>
            <Input type="date" value={extra.d} onChange={(e) => setExtra({ ...extra, d: e.target.value })} className="w-[160px]" />
            <Button size="sm" variant="secondary" disabled={!extra.o || !extra.d} onClick={() => ix && setExtras([...extras, { o: ix.obra.get(extra.o)!, d: extra.d, programado: 0 }])}>Adicionar</Button>
          </div>
        </ChartCard>
      </EstadoHab>
    </>
  );
}
