import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, MapPin, MapPinOff, Table2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { useTheme } from '@/context/ThemeContext';
import { useMunicipiosManuais, useTitulo } from '@/hooks/queries';
import { agrupar } from '@/lib/motor';
import { carregarMunicipios, criarLocalizador, type Localizador } from '@/lib/municipios';
import { fmtInt, fmtP } from '@/lib/utils';
import { mensagemErro } from '@/lib/api';
import { Card, ErrorState, PageHeader, Select, Skeleton } from '@/components/ui';
import { FiltrosGlobais } from '@/components/FiltrosGlobais';
import { Alternador, ChartCard } from '@/components/ChartCard';
import { HIERARQUIAS, ROTULO_DIM, TabelaCalor, type Dim } from '@/components/mapa/TabelaCalor';
import { MapaMunicipios, type ModoMapa, type PesoCalor, type PontoMapa } from '@/components/mapa/MapaMunicipios';

const CHAVE = 'unigasprod_mapa_v1';

export default function MapaCalor() {
  useTitulo('Mapa de calor');
  const { config, isAdmin } = useAuth();
  const { tema } = useTheme();
  const { f, setF, alternar, recorte, dados, erro, recarregar } = useFiltros();
  const manuais = useMunicipiosManuais();
  const salvo = (() => { try { return JSON.parse(localStorage.getItem(CHAVE) || '{}'); } catch { return {}; } })();
  const [hier, setHier] = useState<string>(salvo.hier ?? 'g-ci-sg');
  const [medida, setMedida] = useState<'volume' | 'pct'>(salvo.medida ?? 'volume');
  const [modoMapa, setModoMapa] = useState<ModoMapa>(salvo.modoMapa ?? 'ambos');
  const [peso, setPeso] = useState<PesoCalor>(salvo.peso ?? 'nexec');
  const [destacada, setDestacada] = useState<string | null>(null);
  const [loc, setLoc] = useState<Localizador | null>(null);
  useEffect(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify({ hier, medida, modoMapa, peso })); } catch { /* ignora */ }
  }, [hier, medida, modoMapa, peso]);

  useEffect(() => {
    let vivo = true;
    carregarMunicipios().then((t) => vivo && setLoc(criarLocalizador(t, config?.ufPadrao ?? 'SP', manuais.data ?? [])));
    return () => { vivo = false; };
  }, [config?.ufPadrao, manuais.data]);

  const dims = (HIERARQUIAS.find((h) => h.id === hier) ?? HIERARQUIAS[0]).dims;

  // o mapa ignora o filtro de município para continuar mostrando todas as cidades
  const { pontos, semCoord } = useMemo(() => {
    if (!recorte || !loc) return { pontos: [] as PontoMapa[], semCoord: [] as { cidade: string; t: number }[] };
    const grupos = agrupar(recorte.nf, 'ci');
    const pts: PontoMapa[] = [], sem: { cidade: string; t: number }[] = [];
    grupos.forEach((g) => {
      const c = loc.achar(g.chave);
      if (c) pts.push({ cidade: g.chave, lat: c.lat, lng: c.lng, t: g.t, e: g.e, n: g.n, pn: g.pn });
      else sem.push({ cidade: g.chave, t: g.t });
    });
    return { pontos: pts, semCoord: sem.sort((a, b) => b.t - a.t) };
  }, [recorte, loc]);

  const filtrar = (d: Dim, v: string) => {
    if (d === 'g') alternar('g', v);
    else if (d === 'ci') alternar('ci', v);
    else if (d === 'sg') alternar('sg', v);
    else if (d === 't') setF({ t: f.t === v ? null : v });
    else if (d === 'c') alternar('c', v as typeof f.c);
    else setF({ q: f.q === v ? '' : v });
  };

  const limite = config?.metaNexecPct ?? 15;

  return (
    <>
      <PageHeader
        eyebrow="Análise geográfica"
        title="Mapa de calor"
        subtitle="Onde as notas acontecem e onde ficam sem execução: cruze gasista, cidade e seguimento."
      />
      <div className="mb-6">
        <FiltrosGlobais />
      </div>
      {erro && !dados ? (
        <Card><ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} /></Card>
      ) : (
        <section className="grid gap-4 min-[1800px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <ChartCard
            title={<span className="inline-flex items-center gap-2"><Table2 className="h-4 w-4 text-brand" /> {dims.map((d) => ROTULO_DIM[d]).join(' › ')}</span>}
            description="Cor mais forte = mais notas. Clique num nome para filtrar o painel."
            carregando={!recorte}
            acao={
              <>
                <Select className="h-8 w-auto rounded-full pl-3 text-[12px]" value={hier} onChange={(e) => setHier(e.target.value)} aria-label="Hierarquia">
                  {HIERARQUIAS.map((h) => <option key={h.id} value={h.id}>{h.dims.map((d) => ROTULO_DIM[d]).join(' › ')}</option>)}
                </Select>
                <Alternador valor={medida} onChange={setMedida} opcoes={[{ v: 'volume', r: 'Notas' }, { v: 'pct', r: '%' }]} rotulo="Medida" />
              </>
            }
          >
            {recorte && <TabelaCalor notas={recorte.nf} dims={dims} medida={medida} onFiltrar={filtrar} onHover={setDestacada} destacada={destacada} />}
          </ChartCard>

          <div className="min-[1800px]:sticky min-[1800px]:top-24 min-[1800px]:self-start">
            <ChartCard
              atraso={0.06}
              title={<span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-brand" /> Municípios no mapa</span>}
              description={recorte ? `${fmtInt(pontos.length)} municípios · bolha = volume, cor = taxa NEXEC` : undefined}
              acao={
                <>
                  <Alternador valor={modoMapa} onChange={setModoMapa} opcoes={[{ v: 'bolhas', r: 'Bolhas' }, { v: 'ambos', r: 'Ambos' }, { v: 'calor', r: 'Calor' }]} rotulo="Camadas do mapa" />
                  {modoMapa !== 'bolhas' && (
                    <Select className="h-8 w-auto rounded-full pl-3 text-[12px]" value={peso} onChange={(e) => setPeso(e.target.value as PesoCalor)} aria-label="Intensidade do calor" icone={<Flame className="h-3.5 w-3.5" />}>
                      <option value="nexec">Calor: NEXEC</option>
                      <option value="exec">Calor: EXEC</option>
                      <option value="total">Calor: volume total</option>
                    </Select>
                  )}
                </>
              }
            >
              {!recorte || !loc ? (
                <Skeleton className="h-[520px] w-full" />
              ) : (
                <>
                  <MapaMunicipios pontos={pontos} modo={modoMapa} peso={peso} escuro={tema === 'dark'} limite={limite} selecionada={f.ci !== 'all' ? f.ci : null} destacada={destacada} onClick={(c) => alternar('ci', c)} />
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[var(--vg-muted)]">
                    <span className="font-semibold text-[var(--vg-ink)]">Taxa NEXEC</span>
                    <Legenda cor="#16A34A" texto={`até ${fmtP(limite * 0.6)}`} />
                    <Legenda cor="#D97706" texto={`até ${fmtP(limite)} (meta)`} />
                    <Legenda cor="#E30613" texto={`até ${fmtP(limite * 1.6)}`} />
                    <Legenda cor="#8F0410" texto="acima" />
                  </div>
                  {semCoord.length > 0 && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-warning/25 bg-warning/[0.07] px-3 py-2 text-[12px]">
                      <MapPinOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                      <span>
                        <b>{semCoord.length} {semCoord.length === 1 ? 'município' : 'municípios'} sem coordenada</b> ({fmtInt(semCoord.reduce((s, x) => s + x.t, 0))} notas fora do mapa): {semCoord.slice(0, 6).map((x) => x.cidade).join(', ')}
                        {semCoord.length > 6 ? '…' : ''}
                        {isAdmin && <> · <Link to="/admin/municipios" className="font-semibold text-brand hover:underline">cadastrar coordenadas</Link></>}
                      </span>
                    </div>
                  )}
                </>
              )}
            </ChartCard>
          </div>
        </section>
      )}
    </>
  );
}

function Legenda({ cor, texto }: { cor: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white/70" style={{ background: cor }} />
      {texto}
    </span>
  );
}
