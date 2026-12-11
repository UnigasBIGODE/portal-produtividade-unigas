import { useMemo, useState } from 'react';
import { ArrowLeft, CalendarClock, ChevronRight, Plus, Send, Trash2 } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { mensagemErro } from '@/lib/api';
import { fmtD } from '@/lib/datas';
import { fmtP } from '@/lib/utils';
import { GRUPOS_AVANCO, type GrupoAvanco, type Obra } from '@/lib/habitado/tipos';
import { avancoPorGrupo, avancoTotal, nomeObra, passouPrazoSemanal, segundaDaSemana, semLancamentoNaSemana } from '@/lib/habitado/calculos';
import { ehNumero } from '@/lib/habitado/importar';
import { Aviso, Badge, Button, Card, Field, Input, PageHeader, Pills, Textarea } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacao, EstadoHab, StatusBadge, VerComo } from './comum';
import { HistoricoAvanco } from './ObraDetalhe';
import { useAcoesHab } from './acoes';

function proximaLigacao(o: Obra, dias: { d: string; c: string }[], hoje: string) {
  const p = dias.filter((d) => ehNumero(d.c) && d.d >= hoje).sort((a, b) => a.d.localeCompare(b.d))[0];
  return p ? { d: p.d, n: Number(p.c) } : o.ligacao && o.ligacao >= hoje ? { d: o.ligacao, n: null } : null;
}

function Lancar({ o, voltar }: { o: Obra; voltar: () => void }) {
  const { ix, perfil, hoje, dados } = useHab();
  const apto = dados?.aptos?.find((a) => a.o === o.id);
  const pctApto = apto && apto.unidades ? Math.round((apto.feitas / apto.unidades) * 100) : null;
  const acoes = useAcoesHab();
  const toast = useToast();
  const grupos = GRUPOS_AVANCO.filter((g) => (perfil === 'LIGACAO' ? g.k === 'LIG' : perfil === 'ENCARREGADO' ? g.k !== 'LIG' : true));
  const atual = ix ? avancoPorGrupo(o, ix) : {};
  const [pct, setPct] = useState<Partial<Record<GrupoAvanco, number>>>(() => Object.fromEntries(grupos.map((g) => [g.k, atual[g.k]?.pct ?? 0])));
  const [extras, setExtras] = useState<{ item: string; justificativa: string }[]>([]);
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const lig = proximaLigacao(o, ix?.dias.get(o.id) ?? [], hoje);
  const enviar = async () => {
    setEnviando(true);
    setErro(null);
    try {
      await acoes.lancarAvanco({ o: o.id, grupos: pct, extras: extras.filter((x) => x.item.trim()), obs });
      toast({ tipo: 'sucesso', titulo: 'Avanço enviado', descricao: 'O Wagner vai aprovar ou devolver.' });
      voltar();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <div className="mx-auto max-w-xl">
      <Button variant="ghost" size="sm" onClick={voltar} className="mb-3">
        <ArrowLeft className="h-4 w-4" /> Minhas obras
      </Button>
      <Card className="p-5">
        <h2 className="text-[18px] font-semibold leading-tight">{nomeObra(o)}</h2>
        <p className="mt-1 text-[13px] text-muted">{o.municipio} · {o.udas ?? '—'} UDAs · {o.tipologia || '—'}</p>
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-info/10 px-3 py-2 text-[13px] text-info">
          <CalendarClock className="h-4 w-4" /> {lig ? `Ligação programada: ${fmtD(lig.d)}${lig.n ? ` (${lig.n} ligações)` : ''}` : 'Sem ligação programada no cronograma'}
        </p>
        <div className="mt-5 space-y-5">
          {grupos.map((g) => (
            <div key={g.k}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[14.5px] font-semibold">{g.r}</p>
                <span className="text-[20px] font-semibold tabular text-brand">{pct[g.k] ?? 0}%</span>
              </div>
              <p className="mb-2 text-[12px] leading-snug text-muted">{g.itens}</p>
              <input type="range" min={0} max={100} step={5} value={pct[g.k] ?? 0} onChange={(e) => setPct({ ...pct, [g.k]: Number(e.target.value) })} className="h-8 w-full accent-[#E30613]" aria-label={g.r} />
              <div className="mt-1 flex gap-1.5">
                {[0, 25, 50, 75, 100].map((v) => (
                  <button key={v} onClick={() => setPct({ ...pct, [g.k]: v })} className={`flex-1 rounded-lg border py-1.5 text-[12.5px] font-semibold ${pct[g.k] === v ? 'border-brand bg-brand text-white' : 'border-line'}`}>
                    {v}%
                  </button>
                ))}
              </div>
              {atual[g.k] && <p className="mt-1 text-[11.5px] text-muted">Último lançamento: {atual[g.k]!.pct}%</p>}
              {g.k === 'ADQ' && pctApto !== null && (
                <p className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-info/10 px-3 py-2 text-[13px] text-info">
                  Apartamentos: {apto!.feitas} de {apto!.unidades} feitos ({pctApto}%)
                  <button type="button" className="rounded-lg border border-info/40 px-2 py-1 font-semibold" onClick={() => setPct({ ...pct, ADQ: Math.round(pctApto / 5) * 5 })}>Usar {Math.round(pctApto / 5) * 5}%</button>
                </p>
              )}
            </div>
          ))}
          <div>
            <p className="mb-2 text-[14px] font-semibold">Item extra (fora da lista)</p>
            {extras.map((x, i) => (
              <div key={i} className="mb-2 space-y-2 rounded-xl border border-line p-3">
                <div className="flex gap-2">
                  <Input value={x.item} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, item: e.target.value } : y)))} placeholder="O que foi feito" />
                  <Button variant="ghost" size="icon" onClick={() => setExtras(extras.filter((_, j) => j !== i))} aria-label="Remover"><Trash2 className="h-4 w-4" /></Button>
                </div>
                <Textarea rows={2} value={x.justificativa} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, justificativa: e.target.value } : y)))} placeholder="Justificativa (obrigatória)" />
              </div>
            ))}
            <Button variant="secondary" size="sm" onClick={() => setExtras([...extras, { item: '', justificativa: '' }])}><Plus className="h-4 w-4" /> Adicionar item extra</Button>
          </div>
          <Field label="Observação"><Textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></Field>
          {erro && <Aviso>{erro}</Aviso>}
          <Button variant="brand" className="h-12 w-full text-[15px]" loading={enviando} onClick={enviar}><Send className="h-4 w-4" /> Enviar lançamento</Button>
        </div>
      </Card>
      <div className="mt-4"><HistoricoAvanco o={o} /></div>
    </div>
  );
}

export default function MinhasObras() {
  useTitulo('Minhas obras');
  const { dados, ix, hoje, perfil, sigla } = useHab();
  const [ver, setVer] = useState<'andamento' | 'todas'>('andamento');
  const [aberta, setAberta] = useState<string | null>(null);
  const lista = useMemo(() => {
    if (!dados) return [];
    let l = dados.obras;
    if (perfil === 'ENCARREGADO' || perfil === 'LIGACAO') l = l.filter((o) => (perfil === 'LIGACAO' ? o.enc === sigla || o.status === 'LIGACAO' : o.enc === sigla));
    if (ver === 'andamento') l = l.filter((o) => o.status === 'EM_INFRA' || o.status === 'LIGACAO');
    return [...l].sort((a, b) => nomeObra(a).localeCompare(nomeObra(b)));
  }, [dados, perfil, sigla, ver]);
  const o = aberta ? ix?.obra.get(aberta) : null;
  const prazo = passouPrazoSemanal(new Date());

  return (
    <>
      <AvisoSimulacao />
      {o ? (
        <Lancar o={o} voltar={() => setAberta(null)} />
      ) : (
        <>
          <PageHeader eyebrow="Avanço em campo" title="Minhas obras" subtitle={`Lançamento semanal: até sexta às 12h (semana de ${fmtD(segundaDaSemana(hoje))}).`} actions={<VerComo />} />
          <EstadoHab>
            <Pills value={ver} onChange={setVer} itens={[{ value: 'andamento', label: 'Em andamento' }, { value: 'todas', label: 'Todas as minhas' }]} className="mb-4" />
            {!lista.length && <Card className="p-8 text-center text-[14px] text-muted">Nenhuma obra {ver === 'andamento' ? 'em andamento ' : ''}para você agora.</Card>}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {lista.map((x) => {
                const av = ix ? avancoTotal(x, ix) : null;
                const pend = ix ? semLancamentoNaSemana(x, ix, hoje) : false;
                const lig = proximaLigacao(x, ix?.dias.get(x.id) ?? [], hoje);
                return (
                  <button key={x.id} onClick={() => setAberta(x.id)} className="vg-painel flex items-center gap-3 p-4 text-left transition-transform active:scale-[0.99]">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{nomeObra(x)}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
                        <StatusBadge s={x.status} /> {x.municipio}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--vg-track)]">
                          <div className="h-full rounded-full bg-brand" style={{ width: `${av ?? 0}%` }} />
                        </div>
                        <span className="text-[12.5px] font-semibold tabular">{av === null ? '—' : fmtP(av)}</span>
                      </div>
                      <p className="mt-1.5 flex flex-wrap gap-1.5">
                        {pend && <Badge tom={prazo ? 'danger' : 'warning'}>{prazo ? 'Lançamento atrasado' : 'Lançar até sexta 12h'}</Badge>}
                        {lig && <Badge tom="info">Ligação {fmtD(lig.d)}</Badge>}
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
                  </button>
                );
              })}
            </div>
          </EstadoHab>
        </>
      )}
    </>
  );
}
