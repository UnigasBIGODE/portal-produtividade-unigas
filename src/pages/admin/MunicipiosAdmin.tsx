import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin, MapPinOff, Save, Trash2 } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { useMunicipiosManuais, useTitulo } from '@/hooks/queries';
import { carregarMunicipios, criarLocalizador, type Localizador } from '@/lib/municipios';
import { agrupar } from '@/lib/motor';
import { fmtInt, lerNumeroBR } from '@/lib/utils';
import type { MunicipioManual } from '@/lib/types';
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

export default function MunicipiosAdmin() {
  useTitulo('Municípios');
  const { config } = useAuth();
  const { dados } = useFiltros();
  const manuais = useMunicipiosManuais();
  const qc = useQueryClient();
  const toast = useToast();
  const [loc, setLoc] = useState<Localizador | null>(null);
  const [edicao, setEdicao] = useState<Record<string, { lat: string; lng: string }>>({});
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    carregarMunicipios().then((t) => setLoc(criarLocalizador(t, config?.ufPadrao ?? 'SP', manuais.data ?? [])));
  }, [config?.ufPadrao, manuais.data]);

  const cidades = useMemo(() => {
    if (!dados || !loc) return [];
    return agrupar(dados.notas, 'ci')
      .map((g) => ({ cidade: g.chave, t: g.t, pos: loc.achar(g.chave) }))
      .sort((a, b) => Number(!!a.pos) - Number(!!b.pos) || b.t - a.t);
  }, [dados, loc]);
  const faltando = cidades.filter((c) => !c.pos).length;

  const salvar = async (itens: (Partial<MunicipioManual> & { cidade: string; remover?: boolean })[]) => {
    setSalvando(true);
    try {
      const r = await api<MunicipioManual[]>('salvarMunicipios', { itens });
      qc.setQueryData(['municipios', undefined], r);
      await qc.invalidateQueries({ queryKey: ['municipios'] });
      setEdicao({});
      toast({ tipo: 'sucesso', titulo: 'Coordenadas salvas' });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  };
  const pendentes = Object.entries(edicao).filter(([, v]) => v.lat && v.lng);

  return (
    <>
      <PageHeader
        eyebrow="Administração"
        title="Municípios no mapa"
        subtitle={`A localização vem da tabela do IBGE (UF padrão: ${config?.ufPadrao ?? 'SP'}). Cidades com nome diferente ou abreviado precisam de coordenada manual.`}
        actions={
          <Button variant="brand" disabled={!pendentes.length} loading={salvando} onClick={() => salvar(pendentes.map(([cidade, v]) => ({ cidade, lat: lerNumeroBR(v.lat), lng: lerNumeroBR(v.lng) })))}>
            <Save className="h-4 w-4" /> Salvar {pendentes.length ? `(${pendentes.length})` : ''}
          </Button>
        }
      />
      <Card className="p-5">
        <CardHeader
          title={faltando ? `${faltando} ${faltando === 1 ? 'município' : 'municípios'} sem coordenada` : 'Todos os municípios do período estão no mapa'}
          description="Dica: no Google Maps, clique com o botão direito no local e copie a latitude e a longitude (ex.: -22,7253 e -47,6492)."
        />
        <div className="mt-4">
          {!loc || !dados ? (
            <Skeleton className="h-60" />
          ) : !cidades.length ? (
            <EmptyState title="Sem notas no período" description="Os municípios aparecem aqui a partir das notas importadas." />
          ) : (
            <div className="max-h-[640px] overflow-auto rounded-2xl">
              <table className="w-full border-separate border-spacing-0 text-[13px]">
                <thead className="sticky top-0 z-[2]">
                  <tr>{['Município', 'Notas', 'Situação', 'Latitude', 'Longitude', ''].map((h) => <th key={h} className="bg-[var(--vg-raised)] px-3 py-2.5 text-left text-[12px] font-semibold text-[var(--vg-muted)] backdrop-blur first:rounded-l-xl last:rounded-r-xl">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {cidades.map((c) => {
                    const e = edicao[c.cidade];
                    return (
                      <tr key={c.cidade}>
                        <td className="border-b border-[var(--vg-line)] px-3 py-2 font-semibold">{c.cidade}</td>
                        <td className="tabular border-b border-[var(--vg-line)] px-3 py-2">{fmtInt(c.t)}</td>
                        <td className="border-b border-[var(--vg-line)] px-3 py-2">
                          {c.pos ? (c.pos.manual ? <Badge tom="info"><MapPin className="h-3 w-3" /> Manual</Badge> : <Badge tom="success"><MapPin className="h-3 w-3" /> IBGE · {c.pos.uf}</Badge>) : <Badge tom="warning"><MapPinOff className="h-3 w-3" /> Sem coordenada</Badge>}
                        </td>
                        <td className="w-[150px] border-b border-[var(--vg-line)] px-2 py-1.5">
                          <Input className="h-8 text-[13px]" placeholder={c.pos ? String(c.pos.lat).replace('.', ',') : '-22,7253'} value={e?.lat ?? ''} onChange={(ev) => setEdicao((x) => ({ ...x, [c.cidade]: { lat: ev.target.value, lng: x[c.cidade]?.lng ?? '' } }))} aria-label={`Latitude de ${c.cidade}`} />
                        </td>
                        <td className="w-[150px] border-b border-[var(--vg-line)] px-2 py-1.5">
                          <Input className="h-8 text-[13px]" placeholder={c.pos ? String(c.pos.lng).replace('.', ',') : '-47,6492'} value={e?.lng ?? ''} onChange={(ev) => setEdicao((x) => ({ ...x, [c.cidade]: { lat: x[c.cidade]?.lat ?? '', lng: ev.target.value } }))} aria-label={`Longitude de ${c.cidade}`} />
                        </td>
                        <td className="border-b border-[var(--vg-line)] px-2">
                          {c.pos?.manual && (
                            <Button size="sm" variant="ghost" className="hover:text-danger" onClick={() => salvar([{ cidade: c.cidade, remover: true }])} aria-label="Remover coordenada manual">
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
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
