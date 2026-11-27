import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, IdCard } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { useGasistas, useTitulo } from '@/hooks/queries';
import { maior, ordenarMapa, porGasista, type LinhaGasista } from '@/lib/motor';
import { fmtBRL, fmtInt, fmtP, ok } from '@/lib/utils';
import { mensagemErro } from '@/lib/api';
import { exportarExcel } from '@/lib/exportar';
import { Badge, Button, Card, ErrorState, PageHeader } from '@/components/ui';
import { FiltrosGlobais } from '@/components/FiltrosGlobais';
import { ChartCard } from '@/components/ChartCard';
import { TabelaDados, type Coluna } from '@/components/TabelaDados';
import { DetalheGasista } from '@/components/DetalheGasista';
import { FichaGasista } from '@/components/FichaGasista';
import { Avatar } from '@/components/Avatar';
import { fmtD } from '@/lib/datas';

export function TagsContrato({ v }: { v: string }) {
  return (
    <span className="inline-flex gap-1">
      {v.split(' / ').filter(Boolean).map((c) => (
        <Badge key={c} tom={c === 'VALE' ? 'brand' : 'neutral'} className="px-2 py-0 text-[11px]">{c}</Badge>
      ))}
    </span>
  );
}

export function colunasGasista(abrir: Set<string>, alternarDetalhe: (k: string) => void, abrirFicha: (l: LinhaGasista) => void, fotos?: Map<string, string | undefined>): Coluna<LinhaGasista>[] {
  return [
    {
      k: 'g',
      rotulo: 'Gasista',
      celula: (l) => (
        <button onClick={() => abrirFicha(l)} className="flex items-center gap-2.5 text-left font-semibold hover:text-brand">
          <Avatar nome={l.g} foto={fotos?.get(l.g)} simples className="h-7 w-7 text-[10px]" />
          <span className="max-w-[190px] truncate">{l.g}</span>
        </button>
      ),
    },
    { k: 'contratos', rotulo: 'Contrato', celula: (l) => <TagsContrato v={l.contratos} />, esconder: 'md' },
    { k: 't', rotulo: 'Total', tipo: 'int' },
    { k: 'e', rotulo: 'EXEC', tipo: 'int' },
    { k: 'n', rotulo: 'NEXEC', tipo: 'int', celula: (l) => <span className={l.n ? 'font-semibold text-brand' : ''}>{fmtInt(l.n)}</span> },
    { k: 'pn', rotulo: '% NEXEC', tipo: 'barra' },
    { k: 'sal', rotulo: 'Salário', tipo: 'brl', esconder: '3xl' },
    { k: 'comb', rotulo: 'Combustível', tipo: 'brl', esconder: '3xl' },
    { k: 'ped', rotulo: 'Pedágio', tipo: 'brl', esconder: '3xl' },
    { k: 'out', rotulo: 'Outras', tipo: 'brl', esconder: '3xl' },
    { k: 'tot', rotulo: 'Custo total', tipo: 'brl', esconder: 'lg', celula: (l) => <b>{fmtBRL(l.tot)}</b> },
    { k: 'cpe', rotulo: 'Custo/EXEC', tipo: 'brl', esconder: 'lg' },
    { k: 'receita', rotulo: 'Receita', tipo: 'brl', esconder: 'lg', celula: (l) => (l.receita ? <span className="font-semibold text-success">{fmtBRL(l.receita)}</span> : <span className="text-muted">—</span>) },
    { k: 'margem', rotulo: 'Margem', tipo: 'brl', esconder: 'xl', celula: (l) => (l.receita ? <span className={l.margem >= 0 ? 'text-success' : 'font-semibold text-danger'}>{fmtBRL(l.margem)}</span> : <span className="text-muted">—</span>) },
    { k: 'meta', rotulo: 'Meta CI', tipo: 'int', esconder: 'xl', celula: (l) => (l.meta ? fmtInt(l.meta) : <span className="text-muted">—</span>) },
    { k: 'at', rotulo: 'Ating.', tipo: 'pct', esconder: 'xl', celula: (l) => (ok(l.at) ? <span className={l.at < 90 ? 'font-semibold text-brand' : 'text-success'}>{fmtP(l.at)}</span> : <span className="text-muted">—</span>) },
    {
      k: 'mot',
      rotulo: 'Principais NEXEC',
      semOrdem: true,
      esconder: '3xl',
      className: 'max-w-[260px] whitespace-normal',
      celula: (l) =>
        l.n ? (
          <span className="block text-[12px] leading-snug text-muted">
            {ordenarMapa(l.motivos).slice(0, 2).map(([k, v]) => `${k} (${v})`).join(' · ')}
            <br />
            {ordenarMapa(l.cidadesNexec).slice(0, 2).map(([k, v]) => `${k} (${v})`).join(' · ')}
          </span>
        ) : (
          <span className="text-[12px] text-muted">Sem NEXEC</span>
        ),
    },
    {
      k: 'acoes',
      rotulo: '',
      semOrdem: true,
      celula: (l) => (
        <span className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => abrirFicha(l)} aria-label={`Ficha de ${l.g}`}>
            <IdCard className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant={abrir.has(l.chave) ? 'secondary' : 'ghost'} onClick={() => alternarDetalhe(l.chave)} aria-expanded={abrir.has(l.chave)}>
            {abrir.has(l.chave) ? 'Fechar' : 'Detalhar'} {abrir.has(l.chave) ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>
        </span>
      ),
    },
  ];
}

export function rodapeGasistas(ls: LinhaGasista[]) {
  const s = (k: keyof LinhaGasista) => ls.reduce((a, r) => a + ((r[k] as number) || 0), 0);
  const t = s('t'), n = s('n'), tot = s('tot'), nsE = s('nsE'), meta = s('meta'), mE = s('metaExec');
  return { g: `Total · ${ls.length} gasistas`, t: fmtInt(t), e: fmtInt(s('e')), n: fmtInt(n), pn: fmtP(t ? (n / t) * 100 : NaN), sal: fmtBRL(s('sal')), comb: fmtBRL(s('comb')), ped: fmtBRL(s('ped')), out: fmtBRL(s('out')), tot: fmtBRL(tot), cpe: fmtBRL(nsE ? tot / nsE : NaN), receita: s('receita') ? fmtBRL(s('receita')) : '', margem: s('receita') ? fmtBRL(s('margem')) : '', meta: meta ? fmtInt(meta) : '', at: meta ? fmtP((mE / meta) * 100) : '' };
}

export default function Gasistas() {
  useTitulo('Gasistas');
  const { config } = useAuth();
  const { f, w, gran, dados, recorte, erro, recarregar } = useFiltros();
  const fotos = useGasistas();
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [ficha, setFicha] = useState<LinhaGasista | null>(null);
  const linhas = useMemo(() => (recorte ? porGasista(recorte) : []), [recorte]);
  const mapaFotos = useMemo(() => new Map((fotos.data ?? []).map((g) => [g.nome, g.foto])), [fotos.data]);
  const alternarDetalhe = (k: string) => setAbertos((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  return (
    <>
      <PageHeader
        eyebrow="Produtividade + custos"
        title="Ranking de gasistas"
        subtitle={`${fmtInt(linhas.length)} gasistas no período ${fmtD(w.de)} a ${fmtD(w.ate)} · todos os registros, sem omissão`}
        actions={
          <Button
            variant="secondary"
            disabled={!linhas.length}
            onClick={() =>
              exportarExcel(
                [{ nome: 'Gasistas', linhas: linhas.map((l) => ({ Gasista: l.g, Contrato: l.contratos, Total: l.t, EXEC: l.e, NEXEC: l.n, '% NEXEC': ok(l.pn) ? Math.round(l.pn * 10) / 10 : '', Salário: l.sal, Combustível: l.comb, Pedágio: l.ped, Outras: l.out, 'Custo total': l.tot, 'Custo por EXEC': ok(l.cpe) ? l.cpe : '', Receita: l.receita || '', Margem: l.receita ? l.margem : '', 'Meta CI': l.meta || '', 'Atingimento %': ok(l.at) ? Math.round(l.at * 10) / 10 : '', 'Principal motivo NEXEC': maior(l.motivos)?.[0] ?? '' })) }],
                `gasistas_${w.de}_a_${w.ate}`,
              )
            }
          >
            <Download className="h-4 w-4" /> Excel
          </Button>
        }
      />
      <div className="mb-6"><FiltrosGlobais /></div>
      {erro && !dados ? (
        <Card><ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} /></Card>
      ) : (
        <ChartCard title="Produtividade e custos por gasista" description="Clique no cabeçalho para ordenar · Detalhar abre serviços, motivos, municípios e a evolução" carregando={!recorte}>
          {recorte && dados && (
            <TabelaDados
              numerar
              linhas={linhas}
              chave={(l) => l.chave}
              colunas={colunasGasista(abertos, alternarDetalhe, setFicha, mapaFotos)}
              ordemInicial={{ k: 't', d: -1 }}
              rodape={rodapeGasistas(linhas)}
              aberto={abertos}
              detalhe={(l) => <DetalheGasista gasista={l.g} recorte={recorte} dados={dados} f={f} gran={gran} dia={config?.cicloDia ?? 16} />}
              alturaMax={760}
            />
          )}
        </ChartCard>
      )}
      <FichaGasista nome={ficha?.g ?? null} linha={ficha ?? undefined} onClose={() => setFicha(null)} />
    </>
  );
}
