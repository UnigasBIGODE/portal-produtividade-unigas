import { useMemo, useState } from 'react';
import { CheckCircle2, Layers, MapPin, RotateCcw, Search, Tag, Wrench } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { mensagemErro } from '@/lib/api';
import { fmtD } from '@/lib/datas';
import { fmtBRL, fmtInt } from '@/lib/utils';
import { norm } from '@/lib/habitado/importar';
import { infoSit, ROTULO_REG, ROTULO_SERV, SITUACOES, type Situacao } from '@/lib/casas/tipos';
import type { Unidade } from '@/lib/casas/calculos';
import { TabelaDados } from '@/components/TabelaDados';
import { ChartCard } from '@/components/ChartCard';
import { Button, Card, Input, PageHeader, Select } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { BotoesExportar } from '@/pages/habitado/comum';
import { useCas } from './useCas';
import { Cartao, DetalheNota, EstadoCas, SeloSit } from './comum';

const CLS = 'h-9 w-auto max-w-[280px] flex-1 sm:flex-none rounded-full pl-3 text-[13px]';
const PASSO = 200;
const ORDEM = new Map(SITUACOES.map((s, i) => [s.k, i]));

export default function NotasCas() {
  useTitulo('Notas · Casas/Ramal');
  const cas = useCas();
  const toast = useToast();
  const { calc } = cas;
  const [sit, setSit] = useState<Situacao | ''>('');
  const [serv, setServ] = useState('');
  const [reg, setReg] = useState('');
  const [mes, setMes] = useState('');
  const [seg, setSeg] = useState('');
  const [busca, setBusca] = useState('');
  const [limite, setLimite] = useState(PASSO);
  const [aberta, setAberta] = useState<string | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [lecom, setLecom] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const todas = useMemo(() => calc?.unidades ?? [], [calc]);

  const base = useMemo(() => {
    const t = norm(busca);
    return todas.filter((u) => (!serv || u.serv === serv) && (!reg || u.n.reg === reg) && (!mes || (u.data ?? '').startsWith(mes)) && (!seg || (u.n.segmento || '(sem segmento)') === seg)
      && (!t || norm(`${u.n.nota} ${u.n.endereco} ${u.id} ${u.lecom} ${u.n.cidade}`).includes(t)));
  }, [todas, serv, reg, mes, seg, busca]);
  const cont = useMemo(() => {
    const m = new Map<Situacao, { n: number; v: number }>();
    base.forEach((u) => { const x = m.get(u.sit) ?? { n: 0, v: 0 }; x.n++; x.v += u.valor ?? 0; m.set(u.sit, x); });
    return m;
  }, [base]);
  const linhas = useMemo(() => base.filter((u) => !sit || u.sit === sit).sort((a, b) => ORDEM.get(a.sit)! - ORDEM.get(b.sit)! || (a.data ?? '').localeCompare(b.data ?? '')), [base, sit]);
  const meses = useMemo(() => [...new Set(todas.map((u) => (u.data ?? '').slice(0, 7)).filter(Boolean))].sort().reverse(), [todas]);
  const segs = useMemo(() => [...new Set(todas.map((u) => u.n.segmento || '(sem segmento)'))].sort(), [todas]);
  const editavel = (u: Unidade) => !u.daPlanilha;
  const sel = linhas.filter((u) => marcadas.has(u.k) && editavel(u));
  const visiveis = linhas.slice(0, limite).filter(editavel);
  const limpar = () => { setSit(''); setServ(''); setReg(''); setMes(''); setSeg(''); setBusca(''); };

  const aplicar = async (campos: { lecom?: string; verificado?: boolean }, ok: string) => {
    setOcupado(true);
    try {
      await cas.salvar(sel.map((u) => u.k), campos);
      toast({ tipo: 'sucesso', titulo: ok, descricao: `${sel.length} nota(s)` });
      setMarcadas(new Set());
      setLecom('');
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Casas/Ramal"
        title="Notas"
        subtitle="O que já dá para medir, o que está parado e por quê. Cada nota tem uma linha por serviço."
        actions={<BotoesExportar nome="casas-ramal-notas" abas={() => [{ nome: 'Notas', linhas: linhas.map((u) => ({ Nota: u.n.nota, Serviço: ROTULO_SERV[u.serv], Situação: infoSit(u.sit).r, Região: ROTULO_REG[u.n.reg], Endereço: u.n.endereco, Município: u.n.cidade, Segmento: u.n.segmento, 'Data de execução': u.data ?? '', 'Status SAP': u.n.sap, ID: u.serv === 'RAMAL' ? u.id : '', 'Status GESC': u.n.gStatus, 'Tipo de ramal': u.n.gTipo, Pressão: u.n.gPressao, Diâmetro: u.n.gDiam, Pacote: u.n.pacote, Lecom: u.lecom, 'Etapa do Lecom': u.lec?.etapa ?? '', 'Valor (R$)': u.valor ?? '', Observação: u.p?.obs ?? '' })) }]} />}
      />
      <EstadoCas cas={cas}>
        {calc && (
          <>
            <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Cartao t="Recebido" v={fmtBRL(calc.recebido)} d="Lecoms finalizados no controle" />
              <Cartao t="A receber" v={fmtBRL(calc.aReceber)} d="Lecoms ainda em andamento" />
              {(['PRONTO', 'CONFERIR'] as Situacao[]).map((s) => <Cartao key={s} t={infoSit(s).r} v={`${fmtInt(cont.get(s)?.n ?? 0)} serviços`} d={cont.get(s)?.v ? `${fmtBRL(cont.get(s)!.v)} em Interna e Ligação; ramal ainda sem valor` : infoSit(s).dica} ativo={sit === s} onClick={() => { setSit(sit === s ? '' : s); setLimite(PASSO); }} />)}
            </div>
            <div className="no-print mb-6 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nota, endereço, ID ou Lecom" className="h-10 rounded-full pl-9 text-[14px]" />
                </div>
                <Select value={sit} onChange={(e) => { setSit(e.target.value as Situacao | ''); setLimite(PASSO); }} icone={<CheckCircle2 className="h-4 w-4" />} ativo={!!sit} className={`${CLS} min-w-[240px]`}>
                  <option value="">Todas as situações</option>
                  {SITUACOES.map((s) => <option key={s.k} value={s.k}>{`${s.r} (${fmtInt(cont.get(s.k)?.n ?? 0)})`}</option>)}
                </Select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={serv} onChange={(e) => setServ(e.target.value)} icone={<Wrench className="h-4 w-4" />} ativo={!!serv} className={`${CLS} min-w-[180px]`}><option value="">Todos os serviços</option><option value="RAMAL">Ramal</option><option value="INTERNA">Interna e Ligação</option></Select>
                <Select value={reg} onChange={(e) => setReg(e.target.value)} icone={<MapPin className="h-4 w-4" />} ativo={!!reg} className={`${CLS} min-w-[170px]`}><option value="">Todas as regiões</option><option value="INTERIOR">Interior</option><option value="VALE">Vale</option></Select>
                <Select value={mes} onChange={(e) => setMes(e.target.value)} icone={<Layers className="h-4 w-4" />} ativo={!!mes} className={`${CLS} min-w-[170px]`}><option value="">Todos os meses</option>{meses.map((m) => <option key={m} value={m}>{m.split('-').reverse().join('/')}</option>)}</Select>
                <Select value={seg} onChange={(e) => setSeg(e.target.value)} icone={<Tag className="h-4 w-4" />} ativo={!!seg} className={`${CLS} min-w-[190px]`}><option value="">Todos os segmentos</option>{segs.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
                {(sit || serv || reg || mes || seg || busca) && <Button variant="ghost" size="sm" onClick={limpar}><RotateCcw className="h-3.5 w-3.5" /> Limpar</Button>}
              </div>
            </div>
            {!!sel.length && (
              <Card className="no-print sticky top-24 z-20 mb-4 flex flex-wrap items-center gap-3 p-4">
                <b className="text-[14px]">{fmtInt(sel.length)} selecionada(s)</b>
                <Input inputMode="numeric" value={lecom} onChange={(e) => setLecom(e.target.value.replace(/\D/g, ''))} placeholder="Número do Lecom" aria-label="Número do Lecom" className="h-10 w-44" />
                <Button variant="brand" disabled={!lecom} loading={ocupado} onClick={() => aplicar({ lecom }, `Lecom ${lecom} gravado`)}>Gravar Lecom</Button>
                {sel.some((u) => u.sit === 'CONFERIR') && <Button variant="secondary" loading={ocupado} onClick={() => aplicar({ verificado: true }, 'Marcadas como prontas para medir')}>Ainda não foram medidas</Button>}
                <Button variant="ghost" onClick={() => setMarcadas(new Set())}>Cancelar</Button>
              </Card>
            )}
            <ChartCard title={`${fmtInt(linhas.length)} serviços`} description="Marque as notas para gravar o Lecom em várias de uma vez.">
              <TabelaDados<Unidade>
                linhas={linhas.slice(0, limite)}
                chave={(u) => u.k}
                alturaMax={760}
                colunas={[
                  { k: 'sel', semOrdem: true, rotulo: <input type="checkbox" className="h-4 w-4 accent-[#E30613]" aria-label="Marcar todas as notas mostradas" checked={!!visiveis.length && visiveis.every((u) => marcadas.has(u.k))} onChange={(e) => setMarcadas(e.target.checked ? new Set(visiveis.map((u) => u.k)) : new Set())} />, celula: (u) => (editavel(u) ? <input type="checkbox" className="h-4 w-4 accent-[#E30613]" aria-label={`Marcar nota ${u.n.nota}`} checked={marcadas.has(u.k)} onChange={() => setMarcadas((m) => { const n = new Set(m); if (!n.delete(u.k)) n.add(u.k); return n; })} /> : null) },
                  { k: 'nota', rotulo: 'Nota', valor: (u) => u.n.nota, celula: (u) => <button onClick={() => setAberta(u.k)} className="max-w-[260px] text-left hover:text-brand"><span className="block font-semibold tabular">{u.n.nota}</span><span className="block truncate text-[12.5px] text-muted">{u.n.endereco}</span></button> },
                  { k: 'serv', rotulo: 'Serviço', valor: (u) => u.serv, celula: (u) => <span className="whitespace-nowrap">{ROTULO_SERV[u.serv]}</span> },
                  { k: 'sit', rotulo: 'Situação', valor: (u) => ORDEM.get(u.sit)!, celula: (u) => <SeloSit s={u.sit} /> },
                  { k: 'data', rotulo: 'Executado', valor: (u) => u.data ?? '', celula: (u) => fmtD(u.data) },
                  { k: 'reg', rotulo: 'Região', valor: (u) => u.n.reg, celula: (u) => ROTULO_REG[u.n.reg], esconder: '2xl' },
                  { k: 'sap', rotulo: 'SAP', valor: (u) => u.n.sap, celula: (u) => <span title={u.n.sap}>{u.n.sap.split(' ')[0] || '—'}</span>, esconder: 'xl' },
                  { k: 'id', rotulo: 'ID', valor: (u) => (u.serv === 'RAMAL' ? u.id : ''), celula: (u) => (u.serv === 'RAMAL' ? u.id || <span className="text-muted">sem ID</span> : <span className="text-muted">não usa</span>), esconder: '2xl' },
                  { k: 'lecom', rotulo: 'Lecom', valor: (u) => u.lecom, celula: (u) => u.lecom || <span className="text-muted">—</span> },
                  { k: 'valor', rotulo: 'Valor', num: true, valor: (u) => u.valor ?? -1, celula: (u) => (u.valor === null ? <span className="text-muted">—</span> : fmtBRL(u.valor)) },
                ]}
              />
              {linhas.length > limite && <Button variant="secondary" className="mt-4 self-center" onClick={() => setLimite(limite + PASSO)}>Mostrar mais ({fmtInt(linhas.length - limite)} restantes)</Button>}
            </ChartCard>
          </>
        )}
      </EstadoCas>
      <DetalheNota cas={cas} k={aberta} fechar={() => setAberta(null)} />
    </>
  );
}
