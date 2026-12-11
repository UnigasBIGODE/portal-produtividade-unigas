import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Car, Pencil, Search, Trash2 } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useFiltros } from '@/context/FiltrosContext';
import { useGasistas, usePlacas, useTitulo } from '@/hooks/queries';
import { fmtD } from '@/lib/datas';
import type { Placa } from '@/lib/types';
import { Aviso, Badge, Button, Card, CardHeader, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const norm = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '');
const fmtPlaca = (p: string) => (p.length === 7 ? `${p.slice(0, 3)}-${p.slice(3)}` : p);
/** Período cobre a data? (fim vazio = até hoje) */
const cobre = (p: Placa, d: string) => p.inicio <= d && (!p.fim || p.fim >= d);

/** Quem estava com a placa no dia (para cruzar Golfleet/combustível com a produção). */
export function gasistaDaPlaca(lista: Placa[], placa: string, dia: string) {
  const k = norm(placa);
  return lista.find((p) => p.placa === k && cobre(p, dia))?.gasista ?? null;
}

type Form = { id?: string; placa: string; gasista: string; inicio: string; fim: string; obs: string };
const VAZIO: Form = { placa: '', gasista: '', inicio: hoje(), fim: '', obs: '' };

export default function Placas() {
  useTitulo('Placas e gasistas');
  const q = usePlacas();
  const cad = useGasistas();
  const { dados } = useFiltros();
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<Form>(VAZIO);
  const [edit, setEdit] = useState<Form | null>(null);
  const [dia, setDia] = useState(hoje());
  const [busca, setBusca] = useState('');
  const [salvando, setSalvando] = useState(false);

  const lista = q.data ?? [];
  const nomes = useMemo(() => {
    const s = new Set<string>();
    (cad.data ?? []).forEach((g) => s.add(g.nome));
    (dados?.notas ?? []).forEach((n) => s.add(n.g));
    return [...s].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [cad.data, dados]);
  const placas = useMemo(() => [...new Set(lista.map((p) => p.placa))].sort(), [lista]);
  const noDia = useMemo(() => placas.map((pl) => ({ placa: pl, gasista: gasistaDaPlaca(lista, pl, dia) })), [placas, lista, dia]);
  const historico = useMemo(() => {
    const b = norm(busca), t = busca.trim().toLowerCase();
    return [...lista]
      .filter((p) => !busca || p.placa.includes(b) || p.gasista.toLowerCase().includes(t))
      .sort((a, b) => (a.placa === b.placa ? b.inicio.localeCompare(a.inicio) : a.placa.localeCompare(b.placa)));
  }, [lista, busca]);
  const atual = f.placa ? lista.find((p) => p.placa === norm(f.placa) && !p.fim) : undefined;

  const enviar = async (corpo: { salvar?: Form[]; excluir?: string[] }, ok: string) => {
    setSalvando(true);
    try {
      await api<Placa[]>('salvarPlacas', corpo);
      await qc.invalidateQueries({ queryKey: ['placas'] });
      toast({ tipo: 'sucesso', titulo: ok });
      return true;
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
      return false;
    } finally {
      setSalvando(false);
    }
  };

  const registrar = async () => {
    if (!norm(f.placa) || !f.gasista.trim() || !f.inicio) return toast({ tipo: 'erro', titulo: 'Preencha placa, gasista e data' });
    if (await enviar({ salvar: [{ ...f, placa: norm(f.placa), fim: '' }] }, `${fmtPlaca(norm(f.placa))} agora com ${f.gasista.trim()}`)) setF({ ...VAZIO, inicio: f.inicio });
  };

  if (q.isError) return <ErrorState mensagem={mensagemErro(q.error)} onRetry={() => q.refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administração · AT" title="Placas e gasistas" subtitle="Com quem estava cada carro em cada dia. É assim que o km do Golfleet e o combustível/pedágio por placa vão para o gasista certo." />

      <datalist id="dl-gasistas">{nomes.map((n) => <option key={n} value={n} />)}</datalist>
      <datalist id="dl-placas">{placas.map((p) => <option key={p} value={fmtPlaca(p)} />)}</datalist>

      <Card className="p-5">
        <CardHeader title={<span className="flex items-center gap-2"><ArrowRightLeft className="h-4 w-4" /> Registrar troca de carro</span>} description="Informe a placa, quem passou a usar e desde quando. O período anterior dessa placa é encerrado sozinho no dia anterior." />
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1.6fr_1fr_1.4fr_auto] sm:items-end">
          <Field label="Placa"><Input list="dl-placas" value={f.placa} onChange={(e) => setF({ ...f, placa: e.target.value.toUpperCase() })} placeholder="ABC-1D23" /></Field>
          <Field label="Gasista"><Input list="dl-gasistas" value={f.gasista} onChange={(e) => setF({ ...f, gasista: e.target.value })} placeholder="Nome do gasista" /></Field>
          <Field label="A partir de"><Input type="date" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></Field>
          <Field label="Observação"><Input value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} placeholder="opcional" /></Field>
          <Button onClick={registrar} disabled={salvando}>Registrar</Button>
        </div>
        {atual && <p className="mt-3 text-[13px] text-muted">Hoje essa placa está com <b className="text-fg">{atual.gasista}</b> desde {fmtD(atual.inicio)}. Ao registrar, esse período termina em {f.inicio ? fmtD(new Date(Date.parse(f.inicio + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10)) : '—'}.</p>}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Card className="p-5">
          <CardHeader title="Com quem estava cada carro" description="Escolha um dia para conferir." action={<Input type="date" className="w-40" value={dia} onChange={(e) => setDia(e.target.value || hoje())} />} />
          {q.isLoading ? <Skeleton className="mt-4 h-40" /> : !placas.length ? (
            <EmptyState className="mt-4" icon={<Car className="h-6 w-6" />} title="Nenhuma placa cadastrada" description="Registre a primeira troca acima." />
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {noDia.map((r) => (
                <li key={r.placa} className="flex items-center justify-between py-2.5 text-[14px]">
                  <span className="font-mono font-semibold">{fmtPlaca(r.placa)}</span>
                  {r.gasista ? <span>{r.gasista}</span> : <Badge tom="warning">sem gasista nesse dia</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <CardHeader title="Histórico" description="Todos os períodos. Corrija datas se uma troca foi lançada errada." action={<div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><Input className="w-52 pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Placa ou gasista" /></div>} />
          {q.isLoading ? <Skeleton className="mt-4 h-40" /> : !historico.length ? <p className="mt-4 text-[14px] text-muted">Nada encontrado.</p> : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted"><th className="py-2 pr-3">Placa</th><th className="pr-3">Gasista</th><th className="pr-3">De</th><th className="pr-3">Até</th><th /></tr></thead>
                <tbody className="divide-y divide-line">
                  {historico.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-mono font-semibold">{fmtPlaca(p.placa)}</td>
                      <td className="pr-3">{p.gasista}{p.obs && <span className="block text-[12px] text-muted">{p.obs}</span>}</td>
                      <td className="pr-3">{fmtD(p.inicio)}</td>
                      <td className="pr-3">{p.fim ? fmtD(p.fim) : <Badge tom="success">até hoje</Badge>}</td>
                      <td className="whitespace-nowrap text-right">
                        <Button size="sm" variant="ghost" aria-label="Editar" onClick={() => setEdit({ id: p.id, placa: p.placa, gasista: p.gasista, inicio: p.inicio, fim: p.fim, obs: p.obs })}><Pencil className="h-4 w-4" /></Button>
                        <Button size="sm" variant="ghost" aria-label="Excluir" onClick={() => { if (window.confirm(`Excluir o período de ${fmtPlaca(p.placa)} com ${p.gasista}?`)) enviar({ excluir: [p.id] }, 'Período excluído'); }}><Trash2 className="h-4 w-4" /></Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit ? `Editar ${fmtPlaca(edit.placa)}` : ''} description="Deixe o fim vazio se o carro ainda está com esse gasista." footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button><Button disabled={salvando} onClick={async () => { if (edit && (await enviar({ salvar: [edit] }, 'Período atualizado'))) setEdit(null); }}>Salvar</Button></>}>
        {edit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Gasista" className="sm:col-span-2"><Input list="dl-gasistas" value={edit.gasista} onChange={(e) => setEdit({ ...edit, gasista: e.target.value })} /></Field>
            <Field label="De"><Input type="date" value={edit.inicio} onChange={(e) => setEdit({ ...edit, inicio: e.target.value })} /></Field>
            <Field label="Até"><Input type="date" value={edit.fim} onChange={(e) => setEdit({ ...edit, fim: e.target.value })} /></Field>
            <Field label="Observação" className="sm:col-span-2"><Input value={edit.obs} onChange={(e) => setEdit({ ...edit, obs: e.target.value })} /></Field>
            <Aviso tom="info" className="sm:col-span-2">Se as datas se cruzarem com outro gasista na mesma placa, o portal avisa e não salva.</Aviso>
          </div>
        )}
      </Dialog>
    </div>
  );
}
