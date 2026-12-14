import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, FileUp, Gauge, Upload } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useFiltros } from '@/context/FiltrosContext';
import { useGasistas, usePlacas, useTitulo } from '@/hooks/queries';
import { lerArquivoFrota, ROTULO_FROTA, type LeituraFrota, type TipoFrota } from '@/lib/frota';
import { calcular, indicadores, somar, somaDias, type LinhaBruta } from '@/lib/mops';
import { fmtD } from '@/lib/datas';
import { cn } from '@/lib/utils';
import { Aviso, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, PageHeader, Pills, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

const MOPS_PADRAO = '2026-11-06';
const n0 = (v: number) => (isFinite(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : '—');
const n1 = (v: number) => (isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—');
const brl = (v: number) => (isFinite(v) ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—');
const hm = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`;

/** Variação em %; "bom" diz se subir é bom (serviços) ou ruim (custo, km, horas). */
function Var({ a, d, subirBom = false }: { a: number; d: number; subirBom?: boolean }) {
  if (!isFinite(a) || !isFinite(d) || a === 0) return <span className="text-muted">—</span>;
  const p = ((d - a) / Math.abs(a)) * 100;
  if (Math.abs(p) < 0.5) return <span className="text-muted">0%</span>;
  const bom = p > 0 === subirBom;
  const I = p > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5 font-semibold', bom ? 'text-success' : 'text-danger')}>
      <I className="h-4 w-4" />
      {p > 0 ? '+' : ''}
      {p.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
    </span>
  );
}

export default function ImpactoMops() {
  useTitulo('Impacto do MOPS');
  const { dados } = useFiltros();
  const placasQ = usePlacas();
  const cad = useGasistas();
  const qc = useQueryClient();
  const toast = useToast();
  const frota = useQuery({ queryKey: ['frota'], queryFn: () => api<LinhaBruta[]>('frota'), staleTime: 5 * 60_000 });
  const inp = useRef<HTMLInputElement>(null);
  const [lidos, setLidos] = useState<(LeituraFrota | { erro: string; arquivo: string })[]>([]);
  const [gravando, setGravando] = useState(false);
  const [mops, setMops] = useState(MOPS_PADRAO);
  const [antesDe, setAntesDe] = useState('');
  const [depoisAte, setDepoisAte] = useState('');
  const [reg, setReg] = useState<'TODAS' | 'INTERIOR' | 'VALE'>('TODAS');

  const brutas = frota.data ?? [];
  // períodos padrão: do início dos dados até a véspera do MOPS × do MOPS até o fim dos dados
  const limites = useMemo(() => {
    const ds = brutas.filter((r) => r[0] !== 'HE' && r[0] !== 'COMB').map((r) => r[3]);
    return ds.length ? { min: ds.reduce((a, b) => (b < a ? b : a)), max: ds.reduce((a, b) => (b > a ? b : a)) } : null;
  }, [brutas]);
  const antes = { de: antesDe || limites?.min || somaDias(mops, -30), ate: somaDias(mops, -1) };
  const depois = { de: mops, ate: depoisAte || limites?.max || somaDias(mops, 30) };

  const r = useMemo(
    () => calcular(brutas, placasQ.data ?? [], dados?.notas ?? [], cad.data ?? [], antes, depois),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [brutas, placasQ.data, dados, cad.data, antes.de, antes.ate, depois.de, depois.ate],
  );
  const gs = r.gasistas.filter((g) => reg === 'TODAS' || g.regiao === reg);
  const tA = somar(gs.map((g) => g.antes)), tD = somar(gs.map((g) => g.depois));
  const iA = indicadores(tA), iD = indicadores(tD);

  const escolher = async (files: FileList | null) => {
    if (!files?.length) return;
    const out: typeof lidos = [];
    for (const f of Array.from(files)) {
      try {
        out.push(await lerArquivoFrota(f));
      } catch (e) {
        out.push({ erro: mensagemErro(e), arquivo: f.name });
      }
    }
    setLidos(out);
    if (inp.current) inp.current.value = '';
  };
  const gravar = async () => {
    setGravando(true);
    try {
      for (const l of lidos) {
        if ('erro' in l) continue;
        await api('importarFrota', { tipo: l.tipo, arquivo: l.arquivo, de: l.de, ate: l.ate, linhas: l.linhas });
      }
      await qc.invalidateQueries({ queryKey: ['frota'] });
      toast({ tipo: 'sucesso', titulo: 'Arquivos gravados', descricao: 'Reimportar o mesmo período substitui o que já estava lá.' });
      setLidos([]);
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível gravar', descricao: mensagemErro(e) });
    } finally {
      setGravando(false);
    }
  };

  const linhasKpi: { rot: string; a: number; d: number; fmt: (v: number) => string; subirBom?: boolean; dica?: string }[] = [
    { rot: 'Serviços executados por dia (por gasista)', a: iA.servDia, d: iD.servDia, fmt: n1, subirBom: true },
    { rot: 'Km rodado por dia (por gasista)', a: iA.kmDia, d: iD.kmDia, fmt: n0 },
    { rot: 'Km por serviço executado', a: iA.kmServ, d: iD.kmServ, fmt: n1 },
    { rot: 'Combustível + pedágio por dia', a: iA.custoDia, d: iD.custoDia, fmt: brl, dica: 'combustível estimado' },
    { rot: 'Combustível + pedágio por serviço', a: iA.custoServ, d: iD.custoServ, fmt: brl },
    { rot: 'Pedágio por serviço', a: iA.pedServ, d: iD.pedServ, fmt: brl },
    { rot: 'Combustível por serviço', a: iA.combServ, d: iD.combServ, fmt: brl, dica: 'estimado' },
  ];
  const heA = r.he.reduce((s, h) => s + h.antes, 0), heD = r.he.reduce((s, h) => s + h.depois, 0);
  const nHe = r.he.length || 1;

  if (frota.isError) return <ErrorState mensagem={mensagemErro(frota.error)} onRetry={() => frota.refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administração · AT" title="Impacto do MOPS" subtitle="Antes × depois da roteirização: deslocamento, combustível, pedágio e horas extras. Tudo em médias por dia e por serviço, para comparar períodos de tamanhos diferentes." />

      <Card className="p-5">
        <CardHeader
          title={<span className="flex items-center gap-2"><FileUp className="h-4 w-4" /> Arquivos</span>}
          description="Golfleet (rodagem por dia), CSV de pedágio, relatório resumido de combustível (.xlsx) e PDF de horas extras do Porto Net. O tipo é reconhecido sozinho."
          action={<Button onClick={() => inp.current?.click()}><Upload className="h-4 w-4" /> Escolher arquivos</Button>}
        />
        <input ref={inp} data-testid="arquivos-frota" type="file" multiple accept=".xlsx,.xls,.csv,.pdf" className="hidden" onChange={(e) => escolher(e.target.files)} />
        {lidos.length > 0 && (
          <div className="mt-4 space-y-2">
            {lidos.map((l, i) => (
              <div key={i} className="rounded-xl border border-line p-3 text-[14px]">
                {'erro' in l ? (
                  <p><b>{l.arquivo}</b>: <span className="text-danger">{l.erro}</span></p>
                ) : (
                  <>
                    <p><Badge>{ROTULO_FROTA[l.tipo]}</Badge> <b className="ml-1">{l.arquivo}</b> · {fmtD(l.de)} a {fmtD(l.ate)} · {l.resumo}</p>
                    {l.avisos.map((a) => <p key={a} className="mt-1 text-[13px] text-muted">{a}</p>)}
                  </>
                )}
              </div>
            ))}
            <div className="flex gap-2">
              <Button onClick={gravar} disabled={gravando || !lidos.some((l) => !('erro' in l))}>{gravando ? 'Gravando…' : 'Gravar no portal'}</Button>
              <Button variant="ghost" onClick={() => setLidos([])}>Cancelar</Button>
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2 text-[13px]">
          {(['KM', 'PEDAGIO', 'COMB', 'HE'] as TipoFrota[]).map((t) => (
            <Badge key={t} tom={r.cobertura[t] ? 'success' : 'neutral'}>
              {ROTULO_FROTA[t]}: {r.cobertura[t] ? `${fmtD(r.cobertura[t]!.de)} a ${fmtD(r.cobertura[t]!.ate)}` : 'nada importado'}
            </Badge>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Início do MOPS"><Input type="date" value={mops} onChange={(e) => e.target.value && setMops(e.target.value)} /></Field>
          <Field label="Antes: a partir de" hint={`até ${fmtD(antes.ate)}`}><Input type="date" value={antes.de} onChange={(e) => setAntesDe(e.target.value)} /></Field>
          <Field label="Depois: até" hint={`a partir de ${fmtD(depois.de)}`}><Input type="date" value={depois.ate} onChange={(e) => setDepoisAte(e.target.value)} /></Field>
          <Field label="Região"><Pills value={reg} onChange={setReg} itens={[{ value: 'TODAS', label: 'Todas' }, { value: 'INTERIOR', label: 'Interior' }, { value: 'VALE', label: 'Vale' }]} /></Field>
        </div>
      </Card>

      {frota.isLoading || placasQ.isLoading ? <Skeleton className="h-64" /> : !(placasQ.data ?? []).length ? (
        <EmptyState icon={<Gauge className="h-6 w-6" />} title="Cadastre as placas primeiro" description="Os relatórios de km, combustível e pedágio trazem a frota inteira da empresa. Só entram na conta as placas cadastradas em Placas e gasistas, com o gasista de cada período." />
      ) : (
        <>
          {(tA.diasF < 30 || tD.diasF < 30) && <Aviso tom="warning">Um dos períodos tem poucos dias com km do Golfleet ({tA.diasF} gasista-dias antes, {tD.diasF} depois). A comparação fica mais confiável conforme entram mais meses.</Aviso>}
          {r.semDono.placas.length > 0 && <Aviso tom="warning">{r.semDono.placas.length} placa(s) cadastrada(s) rodaram em dias sem gasista definido ({n0(r.semDono.km)} km, {brl(r.semDono.ped)} de pedágio fora da conta): {r.semDono.placas.join(', ')}. Ajuste os períodos em Placas e gasistas.</Aviso>}
          {r.avisos.map((a) => <Aviso key={a} tom="info">{a}</Aviso>)}

          <Card className="p-5">
            <CardHeader title="Antes × depois" description={`Antes: ${fmtD(antes.de)} a ${fmtD(antes.ate)} · Depois: ${fmtD(depois.de)} a ${fmtD(depois.ate)}. O combustível é estimado: total do mês de cada carro dividido pelos km do Golfleet e aplicado aos km de cada dia.`} />
            <Tabela linhas={linhasKpi} />
            <p className="mt-3 text-[13px] text-muted">Base: {gs.length} gasistas · {n0(tA.serv)} serviços antes, {n0(tD.serv)} depois. Km e custos usam só os dias com dados do Golfleet ({n0(tA.servF)} e {n0(tD.servF)} serviços) · verde = melhorou.</p>
          </Card>

          <Card className="p-5">
            <CardHeader title="Por gasista" description="Km por dia e custo (combustível + pedágio) por serviço." />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted"><th className="py-2 pr-3">Gasista</th><th className="pr-3">Região</th><th className="pr-3 text-right">Serv./dia antes</th><th className="pr-3 text-right">depois</th><th className="pr-3 text-right">Km/dia antes</th><th className="pr-3 text-right">depois</th><th className="pr-3 text-right">R$/serviço antes</th><th className="pr-3 text-right">depois</th><th className="text-right">Var. R$/serv.</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {gs.map((g) => {
                    const a = indicadores(g.antes), d = indicadores(g.depois);
                    return (
                      <tr key={g.nome}>
                        <td className="py-2 pr-3">{g.nome}</td>
                        <td className="pr-3 text-muted">{g.regiao === 'VALE' ? 'Vale' : g.regiao === 'INTERIOR' ? 'Interior' : '—'}</td>
                        <td className="pr-3 text-right">{n1(a.servDia)}</td><td className="pr-3 text-right">{n1(d.servDia)}</td>
                        <td className="pr-3 text-right">{n0(a.kmDia)}</td><td className="pr-3 text-right">{n0(d.kmDia)}</td>
                        <td className="pr-3 text-right">{brl(a.custoServ)}</td><td className="pr-3 text-right">{brl(d.custoServ)}</td>
                        <td className="text-right"><Var a={a.custoServ} d={d.custoServ} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <Card className="p-5">
        <CardHeader title="Horas extras" description={`Do relatório do Porto Net (equipe do Emerson). Média por pessoa por dia útil: ${r.heDias.antes} dias úteis antes e ${r.heDias.depois} depois dentro do período importado.`} />
        {!r.he.length ? <p className="mt-4 text-[14px] text-muted">Nenhum relatório de horas extras no período.</p> : (
          <>
            <Tabela linhas={[
              { rot: 'Total da equipe', a: heA, d: heD, fmt: hm },
              { rot: 'Por pessoa por dia útil (minutos)', a: r.heDias.antes ? heA / nHe / r.heDias.antes : NaN, d: r.heDias.depois ? heD / nHe / r.heDias.depois : NaN, fmt: n1 },
            ]} />
            <details className="mt-4">
              <summary className="cursor-pointer text-[14px] font-medium">Ver por pessoa ({r.he.length})</summary>
              <table className="mt-2 w-full text-[14px]">
                <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted"><th className="py-2 pr-3">Pessoa</th><th className="pr-3 text-right">Antes</th><th className="pr-3 text-right">Depois</th><th className="text-right">Por dia útil (min)</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {r.he.map((h) => (
                    <tr key={h.nome}>
                      <td className="py-2 pr-3">{h.nome}{h.antes100 + h.depois100 > 0 && <span className="ml-2 text-[12px] text-muted">({hm(h.antes100 + h.depois100)} a 100%)</span>}</td>
                      <td className="pr-3 text-right">{hm(h.antes)}</td><td className="pr-3 text-right">{hm(h.depois)}</td>
                      <td className="text-right">{n1(h.antes / (r.heDias.antes || 1))} → {n1(h.depois / (r.heDias.depois || 1))} <Var a={h.antes / (r.heDias.antes || 1)} d={h.depois / (r.heDias.depois || 1)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </Card>
    </div>
  );
}

function Tabela({ linhas }: { linhas: { rot: string; a: number; d: number; fmt: (v: number) => string; subirBom?: boolean; dica?: string }[] }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-[15px]">
        <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted"><th className="py-2 pr-3">Indicador</th><th className="pr-3 text-right">Antes</th><th className="pr-3 text-right">Depois</th><th className="text-right">Variação</th></tr></thead>
        <tbody className="divide-y divide-line">
          {linhas.map((l) => (
            <tr key={l.rot}>
              <td className="py-2.5 pr-3">{l.rot}{l.dica && <span className="ml-2 text-[12px] text-muted">({l.dica})</span>}</td>
              <td className="pr-3 text-right tabular-nums">{l.fmt(l.a)}</td>
              <td className="pr-3 text-right font-semibold tabular-nums">{l.fmt(l.d)}</td>
              <td className="text-right"><Var a={l.a} d={l.d} subirBom={l.subirBom} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

