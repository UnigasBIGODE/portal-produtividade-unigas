import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ListChecks, Save, Wand2 } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { useGasistas, useTitulo } from '@/hooks/queries';
import { ordenarMapa } from '@/lib/motor';
import { sugerirContrato } from '@/lib/regioes';
import { fmtD } from '@/lib/datas';
import { cn, fmtInt, fmtP } from '@/lib/utils';
import type { Contrato, Gasista } from '@/lib/types';
import { Aviso, Badge, Button, Card, CardHeader, EmptyState, PageHeader, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

interface Linha {
  nome: string;
  notas: number;
  interior: number;
  vale: number;
  cidades: Map<string, number>;
  sugestao: { contrato: Contrato; pct: number } | null;
  cadastro: string;
}

export default function GasistasContratos() {
  useTitulo('Gasistas e contratos');
  const { atualizarSessao } = useAuth();
  const { w, dados, f, setF } = useFiltros();
  const cad = useGasistas();
  const qc = useQueryClient();
  const toast = useToast();
  const [escolha, setEscolha] = useState<Record<string, Contrato | ''>>({});
  const [salvando, setSalvando] = useState(false);

  const linhas = useMemo<Linha[]>(() => {
    const m = new Map<string, Linha>();
    const pegar = (nome: string) => m.get(nome) ?? m.set(nome, { nome, notas: 0, interior: 0, vale: 0, cidades: new Map(), sugestao: null, cadastro: '' }).get(nome)!;
    (dados?.notas ?? []).forEach((n) => {
      if (n.d < w.de || n.d > w.ate) return;
      const l = pegar(n.g);
      l.notas++;
      n.c === 'VALE' ? l.vale++ : l.interior++;
      l.cidades.set(n.ci, (l.cidades.get(n.ci) || 0) + 1);
    });
    (cad.data ?? []).forEach((g: Gasista) => {
      const l = pegar(g.nome);
      l.cadastro = g.contrato || '';
    });
    return [...m.values()].map((l) => ({ ...l, sugestao: sugerirContrato(l.cidades) })).sort((a, b) => b.notas - a.notas);
  }, [dados, cad.data, w]);

  useEffect(() => setEscolha({}), [cad.data]);
  const valor = (l: Linha) => (escolha[l.nome] ?? l.cadastro) as Contrato | '';
  const pendentes = linhas.filter((l) => escolha[l.nome] !== undefined && escolha[l.nome] !== l.cadastro);
  const divergentes = linhas.filter((l) => {
    const c = valor(l);
    return c && ((c === 'VALE' && l.interior > 0) || (c === 'INTERIOR' && l.vale > 0));
  });
  const semCadastro = linhas.filter((l) => !valor(l)).length;

  const salvar = async (aplicar: boolean) => {
    const itens = linhas.filter((l) => valor(l)).map((l) => ({ nome: l.nome, contrato: valor(l) }));
    setSalvando(true);
    try {
      const r = await api<{ notasCorrigidas: number; custosCorrigidos: number }>('salvarContratosGasistas', { itens, aplicar });
      await atualizarSessao();
      await qc.invalidateQueries();
      toast({
        tipo: 'sucesso',
        titulo: 'Contratos salvos',
        descricao: aplicar ? `${fmtInt(r.notasCorrigidas)} notas e ${fmtInt(r.custosCorrigidos)} custos corrigidos. As próximas importações já usam esse cadastro.` : 'As próximas importações já usam esse cadastro.',
      });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Administração"
        title="Gasistas e contratos"
        subtitle="Diga a qual contrato cada gasista pertence. Quando a planilha não trouxer a coluna CONTRATO, a importação usa este cadastro."
        actions={
          <>
            <Button variant="secondary" disabled={salvando || (!pendentes.length && !divergentes.length)} onClick={() => salvar(false)}>
              <Save className="h-4 w-4" /> Só salvar
            </Button>
            <Button variant="brand" loading={salvando} disabled={!linhas.some((l) => valor(l))} onClick={() => salvar(true)}>
              <Wand2 className="h-4 w-4" /> Salvar e corrigir notas já importadas
            </Button>
          </>
        }
      />
      <div className="mb-4 space-y-3">
        {divergentes.length > 0 && (
          <Aviso tom="warning">
            <b>{divergentes.length} {divergentes.length === 1 ? 'gasista tem' : 'gasistas têm'} notas no contrato errado</b> neste período. Clique em <b>Salvar e corrigir notas já importadas</b> para acertar as notas e os custos de todos os períodos.
          </Aviso>
        )}
        {(f.de || f.ate) && (
          <Aviso tom="info">
            A lista mostra os gasistas com notas de {fmtD(w.de)} a {fmtD(w.ate)}.{' '}
            <button className="font-semibold underline" onClick={() => setF({ de: '', ate: '' })}>Ver todo o histórico</button>
          </Aviso>
        )}
      </div>
      <Card className="p-5">
        <CardHeader
          title={`${linhas.length} gasistas${semCadastro ? ` · ${semCadastro} sem contrato definido` : ''}`}
          description="A sugestão vem das cidades atendidas: maioria das notas no Vale do Paraíba e Litoral Norte = VALE."
          action={
            <Button
              size="sm"
              variant="secondary"
              disabled={!linhas.some((l) => l.sugestao && l.sugestao.contrato !== valor(l))}
              onClick={() => setEscolha((x) => { const n = { ...x }; linhas.forEach((l) => { if (l.sugestao) n[l.nome] = l.sugestao.contrato; }); return n; })}
            >
              <ListChecks className="h-3.5 w-3.5" /> Usar todas as sugestões
            </Button>
          }
        />
        <div className="mt-4">
          {!dados || cad.isLoading ? (
            <Skeleton className="h-64" />
          ) : !linhas.length ? (
            <EmptyState title="Nenhum gasista no período" />
          ) : (
            <div className="max-h-[680px] overflow-auto rounded-2xl">
              <table className="w-full min-w-[860px] border-separate border-spacing-0 text-[13px]">
                <thead className="sticky top-0 z-[2]">
                  <tr>
                    {['Gasista', 'Notas', 'Nos dados hoje', 'Principais cidades', 'Sugestão', 'Contrato'].map((h, i) => (
                      <th key={h} className={cn('whitespace-nowrap bg-[var(--vg-raised)] px-3 py-2.5 text-[12px] font-semibold text-[var(--vg-muted)] backdrop-blur first:rounded-l-xl last:rounded-r-xl', i === 1 ? 'text-right' : 'text-left')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => {
                    const v = valor(l);
                    const errado = v && ((v === 'VALE' && l.interior > 0) || (v === 'INTERIOR' && l.vale > 0));
                    return (
                      <tr key={l.nome} className={escolha[l.nome] !== undefined && escolha[l.nome] !== l.cadastro ? 'bg-brand/[0.04]' : ''}>
                        <td className="border-b border-[var(--vg-line)] px-3 py-2 font-semibold">{l.nome}</td>
                        <td className="tabular border-b border-[var(--vg-line)] px-3 py-2 text-right">{fmtInt(l.notas)}</td>
                        <td className="border-b border-[var(--vg-line)] px-3 py-2">
                          <span className="inline-flex flex-wrap gap-1">
                            {l.interior > 0 && <Badge tom={errado && v === 'VALE' ? 'danger' : 'neutral'} className="px-2 py-0 text-[11px]">INTERIOR {fmtInt(l.interior)}</Badge>}
                            {l.vale > 0 && <Badge tom={errado && v === 'INTERIOR' ? 'danger' : 'brand'} className="px-2 py-0 text-[11px]">VALE {fmtInt(l.vale)}</Badge>}
                          </span>
                        </td>
                        <td className="max-w-[280px] truncate border-b border-[var(--vg-line)] px-3 py-2 text-[12px] text-muted">{ordenarMapa(l.cidades).slice(0, 3).map(([c, n]) => `${c} (${n})`).join(' · ')}</td>
                        <td className="border-b border-[var(--vg-line)] px-3 py-2 text-[12px]">
                          {l.sugestao ? (
                            <button className="font-semibold hover:text-brand" onClick={() => setEscolha((x) => ({ ...x, [l.nome]: l.sugestao!.contrato }))} title="Usar a sugestão">
                              {l.sugestao.contrato} <span className="font-normal text-muted">({fmtP(l.sugestao.pct)} das notas)</span>
                            </button>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="border-b border-[var(--vg-line)] px-2 py-1.5">
                          <div role="group" aria-label={`Contrato de ${l.nome}`} className="vg-segmento inline-flex rounded-full p-0.5">
                            {(['INTERIOR', 'VALE'] as Contrato[]).map((c) => (
                              <button
                                key={c}
                                type="button"
                                aria-pressed={v === c}
                                onClick={() => setEscolha((x) => ({ ...x, [l.nome]: c }))}
                                className={cn('rounded-full px-3 py-1 text-[12px] font-semibold transition-colors', v === c ? (c === 'VALE' ? 'bg-brand text-white' : 'bg-primary text-primary-fg') : 'text-muted hover:text-fg')}
                              >
                                {c}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
