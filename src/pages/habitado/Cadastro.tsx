import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, Save, Wand2, X } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { api, mensagemErro } from '@/lib/api';
import { linhasDoPdf } from '@/lib/aditivo';
import { nomeObra } from '@/lib/habitado/calculos';
import { CAMPOS_FICHA, FICHA_VAZIA, gerarUnidades, lerChecklist, ordemDoAndar, type DadosApartamentos, type FichaObra, type LinhaGerador, type Unidade } from '@/lib/habitado/adequacao';
import { Aviso, Badge, Button, Card, CardHeader, Field, Input, PageHeader, Select } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacao, EstadoHab } from './comum';

type U = Omit<Unidade, 'id' | 'o'> & { id?: string; chave: string };
let seq = 0;
const comChave = (x: Omit<Unidade, 'id' | 'o'> & { id?: string }): U => ({ ...x, chave: 'k' + ++seq });

export default function CadastroApartamentos() {
  useTitulo('Cadastro de apartamentos');
  const { dados } = useHab();
  const qc = useQueryClient();
  const toast = useToast();
  const [o, setO] = useState('');
  const q = useQuery({ queryKey: ['habApto', o], queryFn: () => api<DadosApartamentos>('habApartamentos', { o }), enabled: !!o, staleTime: 0, refetchOnMount: 'always' });
  const [ficha, setFicha] = useState<FichaObra | null>(null);
  const [unis, setUnis] = useState<U[]>([]);
  const [ger, setGer] = useState<LinhaGerador>({ bloco: 'Único', andarIni: 1, andarFim: 12, finais: '1,2', extras: '' });
  const [avisos, setAvisos] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sujo, setSujo] = useState(false);
  const pdf = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!q.data) return;
    setFicha(q.data.ficha ?? FICHA_VAZIA(o));
    setUnis(q.data.unidades.map(comChave));
    setAvisos([]);
    setSujo(false);
  }, [q.data, o]);

  const obras = useMemo(() => [...(dados?.obras ?? [])].sort((a, b) => nomeObra(a).localeCompare(nomeObra(b))), [dados]);
  const obra = obras.find((x) => x.id === o);
  const comVisita = new Set((q.data?.visitas ?? []).map((v) => v.u));
  const blocos = [...new Set(unis.map((x) => x.bloco))];

  const lerPdf = async (f: File) => {
    try {
      const r = lerChecklist(await linhasDoPdf(await f.arrayBuffer()));
      setFicha((x) => {
        const base = x ?? FICHA_VAZIA(o);
        const n = { ...base };
        (Object.keys(r.ficha) as (keyof FichaObra)[]).forEach((k) => {
          const v = r.ficha[k];
          if (v !== undefined && v !== null && v !== '' && (base[k] === '' || base[k] === null)) (n as Record<string, unknown>)[k] = v;
        });
        return n;
      });
      const manter = unis.filter((x) => x.id && comVisita.has(x.id));
      setUnis([...manter, ...r.unidades.filter((x) => !manter.some((m) => m.bloco === x.bloco && m.unidade === x.unidade)).map(comChave)]);
      setAvisos([`Checklist lido: ${r.unidades.length} unidades em ${new Set(r.unidades.map((x) => x.bloco)).size} bloco(s). Confira a prévia antes de salvar.`, ...r.avisos]);
      setSujo(true);
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não consegui ler o PDF', descricao: mensagemErro(e) });
    }
  };

  const gerar = () => {
    const novas = gerarUnidades(o, ger).map((x) => comChave({ bloco: x.bloco, andar: x.andar, ordemAndar: x.ordemAndar, unidade: x.unidade, ordem: x.ordem }));
    const manter = unis.filter((x) => x.bloco !== ger.bloco || (x.id && comVisita.has(x.id)));
    setUnis([...manter, ...novas.filter((n) => !manter.some((m) => m.bloco === n.bloco && m.unidade === n.unidade))]);
    setSujo(true);
  };

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      const r = await api<DadosApartamentos>('habSalvarCadastro', { o, ficha, unidades: unis.map(({ chave: _c, ...x }) => (void _c, x)) });
      qc.setQueryData(['habApto', o], r);
      qc.invalidateQueries({ queryKey: ['hab'] });
      toast({ tipo: 'sucesso', titulo: 'Cadastro salvo', descricao: `${r.unidades.length} unidades` });
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Adequações"
        title="Cadastro de apartamentos"
        subtitle="Monte a lista de unidades da obra pelo checklist da Comgás, sem digitar apartamento por apartamento."
        actions={o && <Button variant="brand" loading={salvando} disabled={!unis.length} onClick={salvar}><Save className="h-4 w-4" /> Salvar cadastro{sujo ? ' *' : ''}</Button>}
      />
      <EstadoHab>
        <Card className="mb-6 p-5">
          <Field label="Obra (do cronograma)">
            <Select value={o} onChange={(e) => setO(e.target.value)}>
              <option value="">Escolha a obra…</option>
              {obras.map((x) => <option key={x.id} value={x.id}>{nomeObra(x)} · {x.municipio} · NC {x.nc || 'provisória'}</option>)}
            </Select>
          </Field>
        </Card>
        {o && q.isLoading && <p className="text-muted">Carregando…</p>}
        {o && ficha && (
          <div className="space-y-6">
            <Card className="p-5">
              <CardHeader
                title="Dados do checklist"
                description={`Obra ${obra ? nomeObra(obra) : ''} — os campos que o cronograma já tem (endereço, município, NC) continuam vindo de lá.`}
                action={<Button variant="secondary" size="sm" onClick={() => pdf.current?.click()}><FileText className="h-4 w-4" /> Ler PDF do checklist</Button>}
              />
              <input ref={pdf} type="file" accept="application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) lerPdf(f); e.target.value = ''; }} data-testid="pdf-checklist" />
              {avisos.length > 0 && <Aviso tom="info" className="mt-4">{avisos.join(' ')}</Aviso>}
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {CAMPOS_FICHA.map((c) => (
                  <Field key={c.k} label={c.r}>
                    <Input type={c.num ? 'number' : 'text'} value={ficha[c.k] === null ? '' : String(ficha[c.k] ?? '')} onChange={(e) => { setFicha({ ...ficha, [c.k]: c.num ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value }); setSujo(true); }} />
                  </Field>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <CardHeader title="Gerador por bloco" description="Andares 1 a 12 com finais 1,2 geram 11, 12 … 121, 122. Os pontos extras entram no Térreo / áreas comuns. Gerar de novo substitui só as unidades daquele bloco." />
              <div className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_110px_110px_1fr_1.4fr_auto]">
                <Field label="Bloco"><Input value={ger.bloco} onChange={(e) => setGer({ ...ger, bloco: e.target.value })} /></Field>
                <Field label="Andar inicial"><Input type="number" value={ger.andarIni} onChange={(e) => setGer({ ...ger, andarIni: Number(e.target.value) })} /></Field>
                <Field label="Andar final"><Input type="number" value={ger.andarFim} onChange={(e) => setGer({ ...ger, andarFim: Number(e.target.value) })} /></Field>
                <Field label="Finais"><Input value={ger.finais} onChange={(e) => setGer({ ...ger, finais: e.target.value })} placeholder="1,2" /></Field>
                <Field label="Pontos extras"><Input value={ger.extras} onChange={(e) => setGer({ ...ger, extras: e.target.value })} placeholder="Salão de festas" /></Field>
                <Button variant="secondary" onClick={gerar}><Wand2 className="h-4 w-4" /> Gerar</Button>
              </div>
            </Card>

            <Card className="p-5">
              <CardHeader title={`Prévia: ${unis.length} unidades`} description="Clique no × para excluir, no nome para renomear, ou inclua unidades avulsas. Unidades com visita não podem ser excluídas. O número de apartamentos não é comparado com o de medidores." />
              {!unis.length && <p className="mt-4 text-[13.5px] text-muted">Leia o PDF do checklist ou use o gerador.</p>}
              {blocos.map((b) => (
                <div key={b} className="mt-5">
                  <p className="mb-2 text-[15px] font-semibold">Bloco {b} <span className="font-normal text-muted">· {unis.filter((x) => x.bloco === b).length} unidades</span></p>
                  <div className="space-y-1.5">
                    {[...new Set(unis.filter((x) => x.bloco === b).sort((x, y) => y.ordemAndar - x.ordemAndar).map((x) => x.andar))].map((andar) => (
                      <AndarEditor
                        key={andar}
                        andar={andar}
                        unidades={unis.filter((x) => x.bloco === b && x.andar === andar).sort((x, y) => x.ordem - y.ordem)}
                        travadas={comVisita}
                        onRemover={(k) => { setUnis(unis.filter((x) => x.chave !== k)); setSujo(true); }}
                        onRenomear={(k, nome) => { setUnis(unis.map((x) => (x.chave === k ? { ...x, unidade: nome } : x))); setSujo(true); }}
                        onIncluir={(nome) => { const ex = unis.find((x) => x.bloco === b && x.andar === andar); setUnis([...unis, comChave({ bloco: b, andar, ordemAndar: ex?.ordemAndar ?? ordemDoAndar(andar), unidade: nome, ordem: unis.filter((x) => x.bloco === b && x.andar === andar).length })]); setSujo(true); }}
                      />
                    ))}
                  </div>
                  <NovoAndar onAdd={(nome, un) => { setUnis([...unis, comChave({ bloco: b, andar: nome, ordemAndar: ordemDoAndar(nome), unidade: un, ordem: 0 })]); setSujo(true); }} />
                </div>
              ))}
              {erro && <Aviso className="mt-4">{erro}</Aviso>}
            </Card>
          </div>
        )}
      </EstadoHab>
    </>
  );
}

function AndarEditor({ andar, unidades, travadas, onRemover, onRenomear, onIncluir }: { andar: string; unidades: U[]; travadas: Set<string>; onRemover: (k: string) => void; onRenomear: (k: string, n: string) => void; onIncluir: (n: string) => void }) {
  const [novo, setNovo] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line px-3 py-2">
      <span className="w-40 shrink-0 text-[13px] font-semibold text-muted">{andar}</span>
      {unidades.map((u) => {
        const trav = !!u.id && travadas.has(u.id);
        return (
          <Badge key={u.chave} tom={trav ? 'success' : 'neutral'} className="gap-1 py-1">
            <button type="button" onClick={() => { const n = window.prompt('Nome da unidade', u.unidade); if (n && n.trim()) onRenomear(u.chave, n.trim()); }} title="Renomear">{u.unidade}</button>
            {!trav && <button type="button" onClick={() => onRemover(u.chave)} aria-label={`Excluir ${u.unidade}`} className="opacity-60 hover:opacity-100"><X className="h-3 w-3" /></button>}
          </Badge>
        );
      })}
      <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (novo.trim()) { onIncluir(novo.trim()); setNovo(''); } }}>
        <input value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="+ unidade" className="h-7 w-24 rounded-lg border border-line bg-transparent px-2 text-[12.5px]" />
      </form>
    </div>
  );
}

function NovoAndar({ onAdd }: { onAdd: (andar: string, unidade: string) => void }) {
  const [a, setA] = useState('');
  const [u, setU] = useState('');
  return (
    <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (a.trim() && u.trim()) { onAdd(a.trim(), u.trim()); setA(''); setU(''); } }}>
      <Input value={a} onChange={(e) => setA(e.target.value)} placeholder="Novo andar (ex.: Cobertura)" className="h-9 w-56" />
      <Input value={u} onChange={(e) => setU(e.target.value)} placeholder="Unidade" className="h-9 w-32" />
      <Button type="submit" size="sm" variant="ghost"><Plus className="h-4 w-4" /> Incluir andar</Button>
    </form>
  );
}
