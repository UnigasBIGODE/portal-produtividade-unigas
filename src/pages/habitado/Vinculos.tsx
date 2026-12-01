import { useMemo, useState } from 'react';
import { Link2, Receipt } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { mensagemErro } from '@/lib/api';
import { fmtBRL, fmtP } from '@/lib/utils';
import { nomeObra } from '@/lib/habitado/calculos';
import { chaveEndereco, semelhanca } from '@/lib/habitado/importar';
import { ChartCard } from '@/components/ChartCard';
import { Badge, Button, Card, EmptyState, PageHeader, Select } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacao, EstadoHab } from './comum';
import { useAcoesHab } from './acoes';

export default function VinculosHab() {
  useTitulo('Vínculo de BMs');
  const { dados, podeValores } = useHab();
  const acoes = useAcoesHab();
  const toast = useToast();
  const [escolha, setEscolha] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState<string | null>(null);
  const pendentes = useMemo(() => (dados?.bms ?? []).filter((b) => b.vinculo === 'pendente' || !b.o), [dados]);
  const sugestoes = useMemo(() => {
    const obras = dados?.obras ?? [];
    const chaves = obras.map((o) => ({ o, k: chaveEndereco(o.endereco, o.numero) }));
    return new Map(
      pendentes.map((b) => {
        const k = chaveEndereco(b.enderecoOrigem ?? '', '');
        const num = /(\d+)\s*$/.exec(b.enderecoOrigem ?? '')?.[1] ?? '';
        const kk = num ? chaveEndereco((b.enderecoOrigem ?? '').replace(/[,\s]+\d+\s*$/, ''), num) : k;
        return [b.id, chaves.map((x) => ({ o: x.o, s: semelhanca(kk, x.k) + (num && x.o.numero === num ? 0.3 : 0) })).sort((a, b) => b.s - a.s).slice(0, 3)];
      }),
    );
  }, [pendentes, dados]);

  const vincular = async (id: string, o: string) => {
    setSalvando(id);
    try {
      const b = dados!.bms.find((x) => x.id === id)!;
      await acoes.salvarBM({ ...b, o, vincular: true });
      toast({ tipo: 'sucesso', titulo: 'BM vinculado' });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível vincular', descricao: mensagemErro(e) });
    } finally {
      setSalvando(null);
    }
  };

  return (
    <>
      <AvisoSimulacao />
      <PageHeader eyebrow="Habitado · Administração" title="Vínculo de BMs" subtitle="A planilha de BMs não tem Nota de Controle: o portal casa por endereço + número. O que não casou sozinho aparece aqui." />
      <EstadoHab>
        {!dados?.bms.some((b) => b.origem === 'planilha') ? (
          <Card>
            <EmptyState icon={<Receipt className="h-6 w-6" />} title="Aguardando a planilha de BMs" description="Quando a BMS PENDENTES for importada, os BMs cujo endereço não casar com o cronograma (ex.: 'AV MADRE TERESA' × 'AV ME TERESA') aparecem aqui com sugestões." />
          </Card>
        ) : !pendentes.length ? (
          <Card>
            <EmptyState icon={<Link2 className="h-6 w-6" />} title="Todos os BMs estão vinculados" />
          </Card>
        ) : (
          <ChartCard title={`${pendentes.length} BMs sem vínculo`} description="Escolha a obra certa — a sugestão vem da semelhança do endereço">
            <div className="divide-y divide-line">
              {pendentes.map((b) => {
                const sug = sugestoes.get(b.id) ?? [];
                const v = escolha[b.id] ?? sug[0]?.o.id ?? '';
                return (
                  <div key={b.id} className="grid items-center gap-3 py-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto]">
                    <div>
                      <p className="text-[14px] font-semibold">{b.enderecoOrigem}</p>
                      <p className="text-[12px] text-muted">
                        Competência {b.competencia || '—'}
                        {podeValores && b.realizado != null ? ` · ${fmtBRL(b.realizado)}` : ''}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-1">
                        {sug.map((x) => (
                          <button key={x.o.id} onClick={() => setEscolha({ ...escolha, [b.id]: x.o.id })}>
                            <Badge tom={v === x.o.id ? 'brand' : 'neutral'}>{nomeObra(x.o)} · {fmtP(Math.min(1, x.s) * 100)}</Badge>
                          </button>
                        ))}
                      </p>
                    </div>
                    <Select value={v} onChange={(e) => setEscolha({ ...escolha, [b.id]: e.target.value })}>
                      <option value="">Escolha a obra</option>
                      {[...(dados?.obras ?? [])].sort((a, c) => nomeObra(a).localeCompare(nomeObra(c))).map((o) => (
                        <option key={o.id} value={o.id}>{nomeObra(o)} · {o.municipio}</option>
                      ))}
                    </Select>
                    <Button variant="brand" size="sm" disabled={!v} loading={salvando === b.id} onClick={() => vincular(b.id, v)}>
                      <Link2 className="h-4 w-4" /> Vincular
                    </Button>
                  </div>
                );
              })}
            </div>
          </ChartCard>
        )}
      </EstadoHab>
    </>
  );
}
