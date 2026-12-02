import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BadgeDollarSign, Plus, Save, Trash2, Undo2 } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useFiltros } from '@/context/FiltrosContext';
import { usePrecos, useTitulo } from '@/hooks/queries';
import { chaveTipo, criarPrecificador, ehServico } from '@/lib/precos';
import { PrecosServicos } from './PrecosServicos';
import { maior, agrupar } from '@/lib/motor';
import { fmtD } from '@/lib/datas';
import { fmtBRL, fmtInt, lerNumeroBR } from '@/lib/utils';
import type { Contrato, Preco } from '@/lib/types';
import { Aviso, Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, Skeleton, Tabs } from '@/components/ui';
import { useToast } from '@/components/Toast';

type Editavel = Preco & { _novo?: boolean; _sujo?: boolean };
const novoId = () => 'n' + Math.random().toString(36).slice(2, 10);
const num2 = (v: number) => (v ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
const ehPadrao = (p: Preco) => !p.contrato && !p.inicio && !p.fim;

export default function Precos() {
  useTitulo('Preços Comgás');
  const { w, dados } = useFiltros();
  const q = usePrecos();
  const qc = useQueryClient();
  const toast = useToast();
  const [lista, setLista] = useState<Editavel[]>([]);
  const [excluir, setExcluir] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [aba, setAba] = useState<'servico' | 'nota'>('servico');
  useEffect(() => {
    if (q.data) {
      setLista(q.data.filter((p) => !ehServico(p)).map((p) => ({ ...p })));
      setExcluir([]);
    }
  }, [q.data]);

  // tipos de serviço do período (com volume) + os que já têm preço
  const tipos = useMemo(() => {
    const notas = (dados?.notas ?? []).filter((n) => n.d >= w.de && n.d <= w.ate);
    const preco = criarPrecificador(lista);
    const grupos = new Map(agrupar(notas, 't').map((g) => [chaveTipo(g.chave), g]));
    const nomes = new Map<string, string>();
    grupos.forEach((g, k) => nomes.set(k, g.chave));
    lista.forEach((p) => !nomes.has(chaveTipo(p.tipo)) && nomes.set(chaveTipo(p.tipo), p.tipo));
    return [...nomes.entries()]
      .map(([k, nome]) => {
        const g = grupos.get(k);
        let receita = 0, semPreco = 0;
        notas.forEach((n) => {
          if (chaveTipo(n.t) !== k || n.s !== 'EXEC') return;
          const v = preco(n);
          isNaN(v) ? semPreco++ : (receita += v);
        });
        return { k, nome, seg: g ? maior(g.seg)?.[0] ?? '' : '', e: g?.e ?? 0, receita, semPreco, padrao: lista.find((p) => chaveTipo(p.tipo) === k && ehPadrao(p)) };
      })
      .sort((a, b) => Number(!!a.padrao) - Number(!!b.padrao) || b.e - a.e);
  }, [dados, w, lista]);

  const excecoes = lista.filter((p) => !ehPadrao(p));
  const sujos = lista.filter((p) => p._sujo || p._novo).length + excluir.length;
  const semPreco = tipos.filter((t) => t.semPreco > 0);
  const receitaTotal = tipos.reduce((s, t) => s + t.receita, 0);

  const definirPadrao = (nome: string, valor: number) =>
    setLista((ls) => {
      const k = chaveTipo(nome);
      const i = ls.findIndex((p) => chaveTipo(p.tipo) === k && ehPadrao(p));
      if (i >= 0) return ls.map((p, j) => (j === i ? { ...p, valor, _sujo: true } : p));
      return [...ls, { id: novoId(), tipo: nome, contrato: '', valor, inicio: '', fim: '', _novo: true }];
    });
  const mudar = (id: string, p: Partial<Preco>) => setLista((ls) => ls.map((x) => (x.id === id ? { ...x, ...p, _sujo: true } : x)));

  const salvar = async () => {
    setSalvando(true);
    try {
      const salvar = lista.filter((p) => (p._sujo || p._novo) && p.tipo.trim()).map(({ _novo, _sujo, ...p }) => ({ ...p, id: _novo ? undefined : p.id }));
      const r = await api<Preco[]>('salvarPrecos', { salvar, excluir });
      qc.setQueryData(['precos', undefined], r);
      await qc.invalidateQueries({ queryKey: ['precos'] });
      await qc.invalidateQueries({ queryKey: ['dados'] });
      toast({ tipo: 'sucesso', titulo: 'Preços salvos', descricao: 'A receita do painel já usa os valores novos.' });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  };

  const campo = 'h-9 w-full rounded-lg border border-transparent bg-[var(--vg-inner)] px-2 text-[13px] outline-none transition focus:border-brand/40 focus:bg-card focus:ring-2 focus:ring-brand/15 dark:[color-scheme:dark]';
  const th = 'whitespace-nowrap bg-[var(--vg-raised)] px-3 py-2.5 text-[12px] font-semibold text-[var(--vg-muted)] backdrop-blur first:rounded-l-xl last:rounded-r-xl';

  return (
    <>
      <PageHeader
        eyebrow="Administração"
        title="Preços Comgás"
        subtitle="Quanto a Comgás paga. Com a tabela do aditivo, cada nota EXEC vira receita pela soma dos serviços executados nela; sem os serviços, vale o preço por tipo de nota. Margem = receita − custo operacional."
        actions={
          aba === 'nota' && (
          <>
            {sujos > 0 && (
              <Button variant="ghost" onClick={() => { setLista((q.data ?? []).filter((p) => !ehServico(p)).map((p) => ({ ...p }))); setExcluir([]); }}>
                <Undo2 className="h-4 w-4" /> Descartar
              </Button>
            )}
            <Button variant="brand" disabled={!sujos} loading={salvando} onClick={salvar}>
              <Save className="h-4 w-4" /> Salvar {sujos ? `(${sujos})` : ''}
            </Button>
          </>
          )
        }
      />
      <Tabs value={aba} onChange={setAba} itens={[{ value: 'servico', label: 'Por serviço (aditivo)' }, { value: 'nota', label: 'Por tipo de nota' }]} className="mb-5" />
      {q.isLoading ? (
        <Skeleton className="h-72" />
      ) : q.isError ? (
        <Card><ErrorState mensagem={mensagemErro(q.error)} onRetry={() => q.refetch()} /></Card>
      ) : aba === 'servico' ? (
        <PrecosServicos precos={q.data ?? []} />
      ) : (
        <div className="space-y-4">
          {semPreco.length > 0 && (
            <Aviso tom="warning">
              <b>{semPreco.length} {semPreco.length === 1 ? 'tipo de serviço está' : 'tipos de serviço estão'} sem preço</b> ({fmtInt(semPreco.reduce((s, t) => s + t.semPreco, 0))} notas EXEC no período não entram na receita): {semPreco.slice(0, 5).map((t) => t.nome).join(', ')}{semPreco.length > 5 ? '…' : ''}.
            </Aviso>
          )}
          <Card className="p-5">
            <CardHeader
              title={<span className="inline-flex items-center gap-2"><BadgeDollarSign className="h-4 w-4 text-brand" /> Preço por tipo de serviço</span>}
              description={`Valor que vale para os dois contratos e qualquer data. Volume e receita de ${fmtD(w.de)} a ${fmtD(w.ate)}: ${fmtBRL(receitaTotal)}.`}
            />
            <div className="mt-4">
              {!tipos.length ? (
                <EmptyState title="Nenhum tipo de serviço ainda" description="Importe a base de notas ou a planilha de preços (Formato 3)." />
              ) : (
                <div className="max-h-[620px] overflow-auto rounded-2xl">
                  <table className="w-full min-w-[760px] border-separate border-spacing-0 text-[13px]">
                    <thead className="sticky top-0 z-[2]">
                      <tr>
                        <th className={`${th} text-left`}>Tipo de serviço</th>
                        <th className={`${th} text-left`}>Seguimento</th>
                        <th className={`${th} text-right`}>EXEC no período</th>
                        <th className={`${th} text-right`}>Preço (R$)</th>
                        <th className={`${th} text-right`}>Receita no período</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tipos.map((t) => (
                        <tr key={t.k} className={t.padrao && (t.padrao as Editavel)._sujo ? 'bg-brand/[0.04]' : ''}>
                          <td className="border-b border-[var(--vg-line)] px-3 py-1.5 font-semibold">
                            {t.nome}
                            {!t.padrao && <Badge tom="warning" className="ml-2 px-2 py-0 text-[10.5px]">sem preço</Badge>}
                          </td>
                          <td className="border-b border-[var(--vg-line)] px-3 py-1.5 text-muted">{t.seg || '—'}</td>
                          <td className="tabular border-b border-[var(--vg-line)] px-3 py-1.5 text-right">{fmtInt(t.e)}</td>
                          <td className="w-[150px] border-b border-[var(--vg-line)] px-1 py-1">
                            <input
                              key={t.k + (t.padrao?.valor ?? '')}
                              className={`${campo} tabular text-right`}
                              defaultValue={num2(t.padrao?.valor ?? 0)}
                              inputMode="decimal"
                              placeholder="0,00"
                              aria-label={`Preço de ${t.nome}`}
                              onBlur={(e) => {
                                const v = lerNumeroBR(e.target.value);
                                if (v !== (t.padrao?.valor ?? 0) && (v > 0 || t.padrao)) definirPadrao(t.nome, v);
                              }}
                            />
                          </td>
                          <td className="tabular border-b border-[var(--vg-line)] px-3 py-1.5 text-right font-semibold">{t.receita ? fmtBRL(t.receita) : <span className="text-muted">—</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <CardHeader
              title="Exceções por contrato ou vigência"
              description="Use quando o preço for diferente no INTERIOR e no VALE, ou mudar a partir de uma data (reajuste). Vale sempre o preço mais específico."
              action={
                <Button size="sm" variant="secondary" onClick={() => setLista((ls) => [...ls, { id: novoId(), tipo: tipos[0]?.nome ?? '', contrato: 'VALE', valor: 0, inicio: '', fim: '', _novo: true }])}>
                  <Plus className="h-3.5 w-3.5" /> Adicionar exceção
                </Button>
              }
            />
            <div className="mt-4">
              {!excecoes.length ? (
                <p className="text-[13px] text-muted">Nenhuma exceção: o preço por tipo vale para os dois contratos e qualquer data.</p>
              ) : (
                <div className="overflow-auto rounded-2xl">
                  <datalist id="tipos-servico">{tipos.map((t) => <option key={t.k} value={t.nome} />)}</datalist>
                  <table className="w-full min-w-[820px] border-separate border-spacing-0 text-[13px]">
                    <thead>
                      <tr>
                        {['Tipo de serviço', 'Contrato', 'A partir de', 'Até', 'Preço (R$)', ''].map((h, i) => (
                          <th key={h + i} className={`${th} ${i === 4 ? 'text-right' : 'text-left'}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {excecoes.map((p) => (
                        <tr key={p.id} className={p._novo || p._sujo ? 'bg-brand/[0.04]' : ''}>
                          <td className="min-w-[240px] border-b border-[var(--vg-line)] px-1 py-1"><input list="tipos-servico" className={campo} value={p.tipo} onChange={(e) => mudar(p.id, { tipo: e.target.value.toUpperCase() })} aria-label="Tipo de serviço" /></td>
                          <td className="border-b border-[var(--vg-line)] px-1 py-1">
                            <select className={campo} value={p.contrato} onChange={(e) => mudar(p.id, { contrato: e.target.value as '' | Contrato })} aria-label="Contrato">
                              <option value="">Os dois</option>
                              <option value="INTERIOR">INTERIOR</option>
                              <option value="VALE">VALE</option>
                            </select>
                          </td>
                          <td className="border-b border-[var(--vg-line)] px-1 py-1"><input type="date" className={campo} value={p.inicio} onChange={(e) => mudar(p.id, { inicio: e.target.value })} aria-label="A partir de" /></td>
                          <td className="border-b border-[var(--vg-line)] px-1 py-1"><input type="date" className={campo} value={p.fim} onChange={(e) => mudar(p.id, { fim: e.target.value })} aria-label="Até" /></td>
                          <td className="w-[140px] border-b border-[var(--vg-line)] px-1 py-1">
                            <input key={p.id + p.valor} className={`${campo} tabular text-right`} defaultValue={num2(p.valor)} inputMode="decimal" placeholder="0,00" onBlur={(e) => { const v = lerNumeroBR(e.target.value); if (v !== p.valor) mudar(p.id, { valor: v }); }} aria-label="Preço" />
                          </td>
                          <td className="border-b border-[var(--vg-line)] px-1">
                            <Button size="sm" variant="ghost" className="hover:text-danger" aria-label="Excluir exceção" onClick={() => { if (!p._novo) setExcluir((x) => [...x, p.id]); setLista((ls) => ls.filter((x) => x.id !== p.id)); }}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
