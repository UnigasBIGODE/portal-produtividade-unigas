import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2, UserPlus, Undo2 } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { useCustos, useTitulo } from '@/hooks/queries';
import { ciclo, fmtD, sobreposicao } from '@/lib/datas';
import { fmtBRL, lerNumeroBR } from '@/lib/utils';
import type { Contrato, Custo } from '@/lib/types';
import { Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

type Editavel = Custo & { _novo?: boolean; _sujo?: boolean };
const num2 = (v: number) => (v ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
const novoId = () => 'n' + Math.random().toString(36).slice(2, 10);

export default function Custos() {
  useTitulo('Custos');
  const { config } = useAuth();
  const { w, dados } = useFiltros();
  const q = useCustos();
  const qc = useQueryClient();
  const toast = useToast();
  const [linhas, setLinhas] = useState<Editavel[]>([]);
  const [excluir, setExcluir] = useState<string[]>([]);
  const [todas, setTodas] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (q.data) {
      setLinhas(q.data.map((c) => ({ ...c })));
      setExcluir([]);
    }
  }, [q.data]);

  const visiveis = useMemo(
    () => linhas.filter((c) => todas || c._novo || sobreposicao(c.inicio, c.fim, w.de, w.ate) > 0).sort((a, b) => b.inicio.localeCompare(a.inicio) || a.contrato.localeCompare(b.contrato) || a.gasista.localeCompare(b.gasista, 'pt-BR')),
    [linhas, todas, w],
  );
  const sujos = linhas.filter((c) => c._sujo || c._novo).length + excluir.length;
  const mudar = (id: string, p: Partial<Custo>) => setLinhas((ls) => ls.map((c) => (c.id === id ? { ...c, ...p, _sujo: true } : c)));
  const total = (c: Custo) => c.salario + c.combustivel + c.pedagio + c.outras;
  const vig = ciclo(w.ate, config?.cicloDia ?? 16);

  const salvar = async () => {
    setSalvando(true);
    try {
      const salvar = linhas.filter((c) => c._sujo || c._novo).map(({ _novo, _sujo, ...c }) => ({ ...c, id: _novo ? undefined : c.id }));
      const r = await api<Custo[]>('salvarCustos', { salvar, excluir });
      qc.setQueryData(['custos', undefined], r);
      await qc.invalidateQueries({ queryKey: ['custos'] });
      await qc.invalidateQueries({ queryKey: ['dados'] });
      toast({ tipo: 'sucesso', titulo: 'Custos salvos', descricao: `${salvar.length} alterados, ${excluir.length} excluídos.` });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  };

  const campo = 'h-9 w-full rounded-lg border border-transparent bg-[var(--vg-inner)] px-2 text-[13px] outline-none transition focus:border-brand/40 focus:bg-card focus:ring-2 focus:ring-brand/15 dark:[color-scheme:dark]';

  return (
    <>
      <PageHeader
        eyebrow="Administração"
        title="Custos por gasista"
        subtitle="Salário/encargos, combustível, pedágio, outras despesas e Meta CI, com vigência (início e fim). No painel, cada valor é rateado pelos dias do período escolhido."
        actions={
          <>
            {sujos > 0 && (
              <Button variant="ghost" onClick={() => { setLinhas((q.data ?? []).map((c) => ({ ...c }))); setExcluir([]); }}>
                <Undo2 className="h-4 w-4" /> Descartar
              </Button>
            )}
            <Button variant="brand" disabled={!sujos} loading={salvando} onClick={salvar}>
              <Save className="h-4 w-4" /> Salvar {sujos ? `(${sujos})` : ''}
            </Button>
          </>
        }
      />
      <Card className="p-5">
        <CardHeader
          title={todas ? 'Todas as vigências' : `Vigências dentro de ${fmtD(w.de)} a ${fmtD(w.ate)}`}
          description="O período segue o filtro global. Edite direto nas células; valores aceitam 1.234,56."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-[13px] text-muted">
                <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} className="h-4 w-4 accent-[#E30613]" /> Mostrar todas
              </label>
              <Button size="sm" variant="secondary" onClick={() => setLinhas((ls) => [{ id: novoId(), gasista: '', contrato: 'INTERIOR', inicio: vig.de, fim: vig.ate, salario: 0, combustivel: 0, pedagio: 0, outras: 0, meta: 0, _novo: true }, ...ls])}>
                <Plus className="h-3.5 w-3.5" /> Adicionar
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!dados}
                onClick={() => {
                  const tem = new Set(linhas.filter((c) => sobreposicao(c.inicio, c.fim, w.de, w.ate)).map((c) => `${c.contrato}|${c.gasista}`));
                  const add = new Map<string, Editavel>();
                  dados?.notas.forEach((n) => {
                    const k = `${n.c}|${n.g}`;
                    if (n.d >= w.de && n.d <= w.ate && !tem.has(k) && !add.has(k)) add.set(k, { id: novoId(), gasista: n.g, contrato: n.c, inicio: vig.de, fim: vig.ate, salario: 0, combustivel: 0, pedagio: 0, outras: 0, meta: 0, _novo: true });
                  });
                  setLinhas((ls) => [...add.values(), ...ls]);
                  toast({ tipo: add.size ? 'sucesso' : 'info', titulo: add.size ? `${add.size} linhas criadas` : 'Todos os gasistas do período já têm custo', descricao: add.size ? `Vigência ${fmtD(vig.de)} a ${fmtD(vig.ate)}. Preencha e salve.` : undefined });
                }}
              >
                <UserPlus className="h-3.5 w-3.5" /> Gasistas sem custo
              </Button>
            </div>
          }
        />
        <div className="mt-4">
          {q.isLoading ? (
            <Skeleton className="h-60" />
          ) : q.isError ? (
            <ErrorState mensagem={mensagemErro(q.error)} onRetry={() => q.refetch()} />
          ) : !visiveis.length ? (
            <EmptyState title="Nenhum custo nesta vigência" description="Adicione linhas, gere a partir dos gasistas com notas no período ou importe a planilha de custos." />
          ) : (
            <div className="max-h-[680px] overflow-auto rounded-2xl">
              <table className="w-full min-w-[1100px] border-separate border-spacing-0 text-[13px]">
                <thead className="sticky top-0 z-[2]">
                  <tr>
                    {['Gasista', 'Contrato', 'Início', 'Fim', 'Salário / Encargos', 'Combustível', 'Pedágio', 'Outras', 'Meta CI', 'Total', ''].map((h, i) => (
                      <th key={h + i} className={`whitespace-nowrap bg-[var(--vg-raised)] px-2 py-2.5 text-[12px] font-semibold text-[var(--vg-muted)] backdrop-blur first:rounded-l-xl last:rounded-r-xl ${i >= 4 && i <= 9 ? 'text-right' : 'text-left'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((c) => (
                    <tr key={c.id} className={c._novo || c._sujo ? 'bg-brand/[0.04]' : ''}>
                      <td className="min-w-[200px] border-b border-[var(--vg-line)] px-1 py-1"><input className={campo} value={c.gasista} onChange={(e) => mudar(c.id, { gasista: e.target.value.toUpperCase() })} aria-label="Gasista" placeholder="NOME DO GASISTA" /></td>
                      <td className="border-b border-[var(--vg-line)] px-1 py-1">
                        <select className={campo} value={c.contrato} onChange={(e) => mudar(c.id, { contrato: e.target.value as Contrato })} aria-label="Contrato">
                          <option>INTERIOR</option>
                          <option>VALE</option>
                        </select>
                      </td>
                      <td className="border-b border-[var(--vg-line)] px-1 py-1"><input type="date" className={campo} value={c.inicio} onChange={(e) => e.target.value && mudar(c.id, { inicio: e.target.value })} aria-label="Início" /></td>
                      <td className="border-b border-[var(--vg-line)] px-1 py-1"><input type="date" className={campo} value={c.fim} onChange={(e) => e.target.value && mudar(c.id, { fim: e.target.value })} aria-label="Fim" /></td>
                      {(['salario', 'combustivel', 'pedagio', 'outras'] as const).map((k) => (
                        <td key={k} className="w-[130px] border-b border-[var(--vg-line)] px-1 py-1">
                          <input className={`${campo} tabular text-right`} defaultValue={num2(c[k])} key={c.id + k + c[k]} inputMode="decimal" placeholder="0,00" onBlur={(e) => { const v = lerNumeroBR(e.target.value); if (v !== c[k]) mudar(c.id, { [k]: v }); }} aria-label={k} />
                        </td>
                      ))}
                      <td className="w-[90px] border-b border-[var(--vg-line)] px-1 py-1">
                        <input className={`${campo} tabular text-right`} defaultValue={c.meta || ''} key={c.id + 'm' + c.meta} inputMode="numeric" placeholder="—" onBlur={(e) => { const v = lerNumeroBR(e.target.value); if (v !== c.meta) mudar(c.id, { meta: v }); }} aria-label="Meta CI" />
                      </td>
                      <td className="tabular whitespace-nowrap border-b border-[var(--vg-line)] px-2 text-right font-semibold">{fmtBRL(total(c))}</td>
                      <td className="border-b border-[var(--vg-line)] px-1">
                        <Button size="sm" variant="ghost" className="hover:text-danger" aria-label="Excluir linha" onClick={() => { if (!c._novo) setExcluir((x) => [...x, c.id]); setLinhas((ls) => ls.filter((x) => x.id !== c.id)); }}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0">
                  <tr>
                    <td colSpan={9} className="border-t border-line bg-[var(--vg-raised)] px-2 py-2.5 font-semibold backdrop-blur">{visiveis.length} lançamentos</td>
                    <td className="tabular border-t border-line bg-[var(--vg-raised)] px-2 py-2.5 text-right font-semibold backdrop-blur">{fmtBRL(visiveis.reduce((s, c) => s + total(c), 0))}</td>
                    <td className="border-t border-line bg-[var(--vg-raised)] backdrop-blur" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
