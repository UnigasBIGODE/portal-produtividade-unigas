import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { fmtD } from '@/lib/datas';
import { fmtInt, fmtP } from '@/lib/utils';
import { ETAPAS_BM, ROTULO_STATUS, nomeEnc, type Obra } from '@/lib/habitado/tipos';
import { avancoTotal, etapaAtual, nomeObra } from '@/lib/habitado/calculos';
import { norm } from '@/lib/habitado/importar';
import { TabelaDados } from '@/components/TabelaDados';
import { ChartCard } from '@/components/ChartCard';
import { Badge, Input, PageHeader } from '@/components/ui';
import { AvisoSimulacao, BotoesExportar, ChipDias, EstadoHab, FiltrosHabitado, StatusBadge, VerComo } from './comum';
import { ObraDetalhe } from './ObraDetalhe';

export default function ObrasHab() {
  useTitulo('Obras · Habitado');
  const { obras, ix, dados, hoje } = useHab();
  const [aberta, setAberta] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const linhas = useMemo(() => {
    if (!ix || !dados) return [];
    const t = norm(busca);
    return obras
      .filter((o) => !t || norm(`${o.endereco} ${o.numero} ${o.municipio} ${o.nc} ${o.condominio}`).includes(t))
      .map((o) => {
        const ea = etapaAtual(o, ix, dados.config, hoje);
        const bm = (ix.bms.get(o.id) ?? [])[0];
        return { o, ea, av: avancoTotal(o, ix), bm };
      });
  }, [obras, ix, dados, hoje, busca]);
  type L = (typeof linhas)[number];
  const udas = linhas.reduce((a, l) => a + (l.o.udas ?? 0), 0);

  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Prédios"
        title="Obras"
        subtitle="Fonte oficial: CRONOGRAMA LNC (abas 2026 e 2027). Clique numa obra para ver e atualizar."
        actions={
          <>
            <VerComo />
            <BotoesExportar
              nome="habitado-obras"
              abas={() => [
                {
                  nome: 'Obras',
                  linhas: linhas.map(({ o, ea, av }) => ({
                    'Nota de Controle': o.nc || '(provisória)',
                    Endereço: o.endereco,
                    Número: o.numero,
                    Município: o.municipio,
                    Região: o.regiao,
                    Encarregado: nomeEnc(o.enc),
                    UDAs: o.udas,
                    Tipologia: o.tipologia,
                    Aparelhos: o.aparelhos,
                    'GAS ON': o.gasOn ?? '',
                    Ligação: o.ligacao ?? '',
                    'Nota de Infra': o.notaInfra,
                    Status: ROTULO_STATUS[o.status],
                    'Etapa atual': ea.etapa?.r ?? 'Concluída',
                    'Dias na etapa': ea.etapa ? ea.dias : '',
                    'Avanço %': av === null ? '' : Math.round(av),
                    Abas: o.abas.join(', '),
                  })),
                },
              ]}
            />
          </>
        }
      />
      <EstadoHab>
        <div className="no-print mb-6">
          <FiltrosHabitado
            semMes
            extra={
              <div className="relative min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Endereço, NC, condomínio…" className="h-9 rounded-full pl-9 text-[13px]" />
              </div>
            }
          />
        </div>
        <ChartCard title={`${fmtInt(linhas.length)} obras · ${fmtInt(udas)} UDAs`} description="Cores dos dias parados: verde até 3 · amarelo 4 a 7 · vermelho 8 ou mais (ajustável em Etapas)">
          <TabelaDados<L>
            linhas={linhas}
            chave={(l) => l.o.id}
            ordemInicial={{ k: 'dias', d: -1 }}
            alturaMax={720}
            colunas={[
              {
                k: 'obra',
                rotulo: 'Obra',
                valor: (l) => nomeObra(l.o),
                celula: (l) => (
                  <button onClick={() => setAberta(l.o.id)} className="max-w-[280px] text-left hover:text-brand">
                    <span className="block truncate font-semibold">{nomeObra(l.o)}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {l.o.nc ? `NC ${l.o.nc}` : <Badge tom="warning">sem NC</Badge>} {l.o.condominio && `· ${l.o.condominio}`}
                    </span>
                  </button>
                ),
              },
              { k: 'mun', rotulo: 'Município', valor: (l) => l.o.municipio, esconder: 'xl' },
              { k: 'reg', rotulo: 'Região', valor: (l) => l.o.regiao, celula: (l) => <Badge tom={l.o.regiao === 'VALE' ? 'brand' : 'neutral'}>{l.o.regiao === 'VALE' ? 'Vale' : 'Interior'}</Badge>, esconder: 'lg' },
              { k: 'enc', rotulo: 'Enc.', valor: (l) => l.o.enc, celula: (l) => <span title={nomeEnc(l.o.enc)}>{l.o.enc || '—'}</span> },
              { k: 'tip', rotulo: 'Tip.', valor: (l) => l.o.tipologia, esconder: '2xl' },
              { k: 'udas', rotulo: 'UDAs', tipo: 'int', valor: (l) => l.o.udas },
              { k: 'gas', rotulo: 'GAS ON', valor: (l) => l.o.gasOn ?? '', celula: (l) => fmtD(l.o.gasOn), esconder: '2xl' },
              { k: 'st', rotulo: 'Status', valor: (l) => l.o.status, celula: (l) => <StatusBadge s={l.o.status} /> },
              { k: 'etapa', rotulo: 'Etapa atual', valor: (l) => l.ea.concluidas, celula: (l) => <span className="block max-w-[200px] truncate text-[12.5px]">{l.ea.etapa ? `${l.ea.concluidas + 1}. ${l.ea.etapa.r}` : 'Todas concluídas'}</span>, esconder: 'xl' },
              { k: 'dias', rotulo: 'Parada há', valor: (l) => (l.ea.etapa && l.o.status !== 'ENCERRADA' ? l.ea.dias : -1), celula: (l) => (l.ea.etapa && l.o.status !== 'ENCERRADA' ? <ChipDias dias={l.ea.dias} cor={l.ea.cor} curto /> : <span className="text-muted">—</span>) },
              { k: 'av', rotulo: 'Avanço', valor: (l) => l.av ?? -1, celula: (l) => (l.av === null ? <span className="text-muted">—</span> : fmtP(l.av)), esconder: 'xl' },
              { k: 'bm', rotulo: 'BM', valor: (l) => l.bm?.etapa ?? '', celula: (l) => (l.bm ? <span className="text-[12.5px]">{ETAPAS_BM.find((e) => e.k === l.bm!.etapa)?.r}</span> : <span className="text-muted">—</span>), esconder: '2xl' },
            ]}
          />
        </ChartCard>
      </EstadoHab>
      <ObraDetalhe id={aberta} fechar={() => setAberta(null)} />
    </>
  );
}

export type { Obra };
