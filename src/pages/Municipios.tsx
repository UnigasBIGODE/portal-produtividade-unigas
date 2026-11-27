import { useMemo, useState } from 'react';
import { useFiltros } from '@/context/FiltrosContext';
import { useTitulo } from '@/hooks/queries';
import { agrupar, maior, ordenarMapa, type Grupo } from '@/lib/motor';
import { fmtBRL, fmtInt, fmtP } from '@/lib/utils';
import { mensagemErro } from '@/lib/api';
import { Card, ErrorState, PageHeader, Tabs } from '@/components/ui';
import { FiltrosGlobais } from '@/components/FiltrosGlobais';
import { ChartCard } from '@/components/ChartCard';
import { TabelaDados, type Coluna } from '@/components/TabelaDados';
import { TagsContrato } from './Gasistas';
import { fmtD } from '@/lib/datas';

type Aba = 'ci' | 'sg' | 't';
const top = (m: Map<string, number>) => {
  const x = maior(m);
  return x ? <span>{x[0]} <span className="text-muted">({fmtInt(x[1])})</span></span> : <span className="text-muted">—</span>;
};

export default function Municipios() {
  useTitulo('Municípios e serviços');
  const { f, alternar, setF, w, recorte, dados, erro, recarregar } = useFiltros();
  const [aba, setAba] = useState<Aba>('ci');
  const grupos = useMemo(() => (recorte ? agrupar(recorte.nf, aba) : []), [recorte, aba]);
  const totalNotas = recorte?.nf.length || 1;
  const t = grupos.reduce((a, g) => a + g.t, 0), n = grupos.reduce((a, g) => a + g.n, 0);

  const comuns: Coluna<Grupo>[] = [
    { k: 't', rotulo: 'Total', tipo: 'int' },
    { k: 'share', rotulo: '% do volume', tipo: 'pct', valor: (g) => (g.t / totalNotas) * 100, esconder: 'lg' },
    { k: 'e', rotulo: 'EXEC', tipo: 'int' },
    { k: 'n', rotulo: 'NEXEC', tipo: 'int', celula: (g) => <span className={g.n ? 'font-semibold text-brand' : ''}>{fmtInt(g.n)}</span> },
    { k: 'pn', rotulo: '% NEXEC', tipo: 'barra' },
    { k: 'receita', rotulo: 'Receita', tipo: 'brl', esconder: 'lg', celula: (g) => (g.receita ? <span className="font-semibold text-success">{fmtBRL(g.receita)}</span> : <span className="text-muted">—</span>) },
    { k: 'receitaPerdida', rotulo: 'Receita não realizada', tipo: 'brl', esconder: '2xl', celula: (g) => (g.receitaPerdida ? <span className="text-brand">{fmtBRL(g.receitaPerdida)}</span> : <span className="text-muted">—</span>) },
  ];
  const nome = (titulo: string, filtrar: (v: string) => void, ativo: string | null): Coluna<Grupo> => ({
    k: 'chave',
    rotulo: titulo,
    celula: (g) => (
      <button onClick={() => filtrar(g.chave)} className={`max-w-[240px] truncate text-left font-semibold hover:text-brand ${ativo === g.chave ? 'text-brand' : ''}`}>{g.chave}</button>
    ),
  });
  const colunas: Record<Aba, Coluna<Grupo>[]> = {
    ci: [
      nome('Município', (v) => alternar('ci', v), f.ci !== 'all' ? f.ci : null),
      { k: 'contratos', rotulo: 'Contrato', celula: (g) => <TagsContrato v={g.contratos} />, esconder: 'md' },
      ...comuns,
      { k: 'segs', rotulo: 'Seguimentos', semOrdem: true, esconder: 'xl', celula: (g) => <span className="text-[12px] text-muted">{ordenarMapa(g.seg).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(' · ')}</span> },
      { k: 'lider', rotulo: 'Técnico líder em NEXEC', valor: (g) => maior(g.gasNexec)?.[0] ?? '', celula: (g) => top(g.gasNexec), esconder: 'lg' },
      { k: 'mot', rotulo: 'Principal motivo NEXEC', valor: (g) => maior(g.motivos)?.[0] ?? '', celula: (g) => top(g.motivos), esconder: '2xl' },
    ],
    sg: [
      nome('Seguimento', (v) => alternar('sg', v), f.sg !== 'all' ? f.sg : null),
      ...comuns,
      { k: 'mot', rotulo: 'Principal contexto de falha', valor: (g) => maior(g.motivos)?.[0] ?? '', celula: (g) => top(g.motivos) },
      { k: 'tipo', rotulo: 'Tipo principal', valor: (g) => maior(g.tipo)?.[0] ?? '', celula: (g) => top(g.tipo), esconder: 'xl' },
      { k: 'cid', rotulo: 'Município com mais NEXEC', valor: (g) => maior(g.cidNexec)?.[0] ?? '', celula: (g) => top(g.cidNexec), esconder: 'lg' },
      { k: 'gas', rotulo: 'Gasista com mais NEXEC', valor: (g) => maior(g.gasNexec)?.[0] ?? '', celula: (g) => top(g.gasNexec), esconder: '2xl' },
    ],
    t: [
      nome('Tipo de serviço', (v) => setF({ t: f.t === v ? null : v }), f.t),
      { k: 'sg', rotulo: 'Seguimento', valor: (g) => maior(g.seg)?.[0] ?? '', celula: (g) => maior(g.seg)?.[0] ?? '—', esconder: 'md' },
      ...comuns,
      { k: 'mot', rotulo: 'Principal contexto de falha', valor: (g) => maior(g.motivos)?.[0] ?? '', celula: (g) => top(g.motivos) },
    ],
  };

  return (
    <>
      <PageHeader eyebrow="Onde e o quê" title="Municípios e serviços" subtitle={`Volume, taxa NEXEC e principais causas de ${fmtD(w.de)} a ${fmtD(w.ate)}`} />
      <div className="mb-6"><FiltrosGlobais /></div>
      {erro && !dados ? (
        <Card><ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} /></Card>
      ) : (
        <ChartCard
          title={<Tabs value={aba} onChange={setAba} itens={[{ value: 'ci', label: 'Municípios' }, { value: 'sg', label: 'Seguimentos' }, { value: 't', label: 'Tipos de serviço' }]} />}
          description={`${fmtInt(grupos.length)} registros · clique no nome para filtrar o painel`}
          carregando={!recorte}
        >
          <TabelaDados key={aba} numerar linhas={grupos} chave={(g) => g.chave} colunas={colunas[aba]} ordemInicial={{ k: 't', d: -1 }} rodape={{ chave: 'Total', t: fmtInt(t), e: fmtInt(t - n), n: fmtInt(n), pn: fmtP(t ? (n / t) * 100 : NaN), receita: fmtBRL(grupos.reduce((a, g) => a + g.receita, 0)), receitaPerdida: fmtBRL(grupos.reduce((a, g) => a + g.receitaPerdida, 0)) }} alturaMax={760} />
        </ChartCard>
      )}
    </>
  );
}
