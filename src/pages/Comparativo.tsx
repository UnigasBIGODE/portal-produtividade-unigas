import { useMemo, useState } from 'react';
import { Filter } from 'lucide-react';
import { Alternador } from '@/components/ChartCard';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { useGasistas, useTitulo } from '@/hooks/queries';
import { agrupar, calcular, janela, porGasista, resumir, type LinhaGasista, type Recorte, type Resumo } from '@/lib/motor';
import { ChartCard } from '@/components/ChartCard';
import { faixas, fmtD, resolverGran, ROTULO_GRAN, type Faixa } from '@/lib/datas';
import { fmtBRL, fmtInt, fmtP, ok } from '@/lib/utils';
import { mensagemErro } from '@/lib/api';
import { Button, Card, ErrorState, PageHeader, Pills } from '@/components/ui';
import { FiltrosGlobais } from '@/components/FiltrosGlobais';
import { TabelaDados } from '@/components/TabelaDados';
import { DetalheGasista } from '@/components/DetalheGasista';
import { FichaGasista } from '@/components/FichaGasista';
import { SeletorGran } from './VisaoGeral';
import { colunasGasista, rodapeGasistas, TagsContrato } from './Gasistas';
import { CONTRATOS, type Contrato } from '@/lib/types';

type Visao = 'periodo' | 'segmento' | 'periodo-segmento';

interface Bloco {
  chave: string;
  faixa: Faixa;
  c: Contrato;
  sg: string | null;
  ordem: number;
  recorte: Recorte;
  k: Resumo;
  gasistas: number;
}

export default function Comparativo() {
  useTitulo('Contrato × período');
  const { config, usuario } = useAuth();
  const { f, setF, w, gran, setGran, dados, erro, recarregar, detalharPeriodo } = useFiltros();
  const fotos = useGasistas();
  const [aba, setAba] = useState('todos');
  const [visao, setVisao] = useState<Visao>(() => (localStorage.getItem('unigasprod_cmp_visao') as Visao) || 'periodo');
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [ficha, setFicha] = useState<LinhaGasista | null>(null);
  const dia = config?.cicloDia ?? 16;
  const g = resolverGran(gran, w.de, w.ate);
  const contratos = (usuario?.contratos ?? CONTRATOS) as Contrato[];

  const blocos = useMemo(() => {
    if (!dados) return [];
    const out: Bloco[] = [];
    const comPeriodo = visao !== 'segmento';
    const comSeg = visao !== 'periodo';
    const listaFaixas: Faixa[] = comPeriodo ? faixas(w.de, w.ate, g, dia) : [{ chave: w.de, de: w.de, ate: w.ate, rotulo: `${fmtD(w.de)} a ${fmtD(w.ate)}` }];
    const segs: (string | null)[] = comSeg ? agrupar(calcular(dados, f, w).nf, 'sg').sort((a, b) => b.t - a.t).map((x) => x.chave) : [null];
    let ordem = 0;
    listaFaixas.forEach((fx) => {
      contratos.forEach((c) => {
        segs.forEach((sg) => {
          const r = calcular(dados, { ...f, c, ...(sg ? { sg } : {}) }, janela(fx.de, fx.ate));
          const k = resumir(r);
          if (sg && !k.total && !k.tot) return;
          out.push({ chave: `${fx.chave}|${c}|${sg ?? ''}`, faixa: fx, c, sg, ordem: ordem++, recorte: r, k, gasistas: new Set([...r.nf.map((n) => n.g), ...r.custos.map((x) => x.g)]).size });
        });
      });
    });
    return out;
  }, [dados, f, w, g, dia, contratos, visao]);
  const total = useMemo(() => (dados ? resumir(calcular(dados, { ...f, c: 'all' }, w)) : null), [dados, f, w]);
  const bloco = visao === 'periodo' ? blocos.find((b) => b.chave === aba) : undefined;
  const mapaFotos = useMemo(() => new Map((fotos.data ?? []).map((x) => [x.nome, x.foto])), [fotos.data]);
  const alternar = (k: string) => setAbertos((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  return (
    <>
      <PageHeader
        eyebrow="Comparativo"
        title="Contrato × período"
        subtitle={`INTERIOR e VALE ${visao === 'segmento' ? 'por segmento' : visao === 'periodo' ? `por ${ROTULO_GRAN[g]}` : `por ${ROTULO_GRAN[g]} e segmento`}, de ${fmtD(w.de)} a ${fmtD(w.ate)}`}
        actions={
          <>
            <Alternador
              valor={visao}
              onChange={(v) => { setVisao(v); setAba('todos'); try { localStorage.setItem('unigasprod_cmp_visao', v); } catch { /* ignora */ } }}
              opcoes={[{ v: 'periodo', r: 'Por período' }, { v: 'segmento', r: 'Por segmento' }, { v: 'periodo-segmento', r: 'Período + segmento' }]}
              rotulo="Agrupar linhas"
            />
            {visao !== 'segmento' && <SeletorGran valor={gran} onChange={setGran} de={w.de} ate={w.ate} />}
          </>
        }
      />
      <div className="mb-6"><FiltrosGlobais /></div>
      {erro && !dados ? (
        <Card><ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} /></Card>
      ) : (
        <>
          {visao === 'periodo' && blocos.length <= 24 && blocos.length > 0 && (
            <Pills
              className="mb-4 flex-wrap"
              value={bloco ? aba : 'todos'}
              onChange={setAba}
              label="Blocos"
              itens={[{ value: 'todos', label: 'Consolidado' }, ...blocos.map((b) => ({ value: b.chave, label: `${b.faixa.rotulo} · ${b.c}` }))]}
            />
          )}
          {!bloco ? (
            <ChartCard
              title="Consolidado financeiro e operacional"
              description={`Uma linha por ${visao === 'segmento' ? 'contrato e segmento' : visao === 'periodo' ? `${ROTULO_GRAN[g]} e contrato` : `${ROTULO_GRAN[g]}, contrato e segmento`} · sempre os dois contratos, os demais filtros valem${visao !== 'periodo' ? ' · o custo de cada gasista é rateado pelas notas dele em cada segmento' : ''}`}
              carregando={!dados}
            >
              <TabelaDados
                linhas={blocos}
                chave={(b) => b.chave}
                key={visao}
                ordemInicial={{ k: visao === 'segmento' ? 'c' : 'ordem', d: 1 }}
                colunas={[
                  ...(visao !== 'segmento' ? [{ k: 'ordem', rotulo: 'Período', valor: (b: Bloco) => b.ordem, celula: (b: Bloco) => <b>{b.faixa.rotulo}</b> }] : []),
                  { k: 'c', rotulo: 'Contrato', valor: (b) => b.c + (visao === 'segmento' ? String(b.ordem).padStart(4, '0') : ''), celula: (b) => <TagsContrato v={b.c} /> },
                  ...(visao !== 'periodo' ? [{ k: 'sg', rotulo: 'Segmento', valor: (b: Bloco) => b.sg ?? '', celula: (b: Bloco) => <b>{b.sg}</b> }] : []),
                  { k: 'gasistas', rotulo: 'Gasistas', tipo: 'int', esconder: 'lg' },
                  { k: 'total', rotulo: 'Total', tipo: 'int', valor: (b) => b.k.total },
                  { k: 'exec', rotulo: 'EXEC', tipo: 'int', valor: (b) => b.k.exec },
                  { k: 'nexec', rotulo: 'NEXEC', tipo: 'int', valor: (b) => b.k.nexec, celula: (b) => <span className={b.k.nexec ? 'font-semibold text-brand' : ''}>{fmtInt(b.k.nexec)}</span> },
                  { k: 'tn', rotulo: '% NEXEC', tipo: 'barra', valor: (b) => b.k.taxaNexec },
                  { k: 'sal', rotulo: 'Salário', tipo: 'brl', valor: (b) => b.k.sal, esconder: '2xl' },
                  { k: 'comb', rotulo: 'Combustível', tipo: 'brl', valor: (b) => b.k.comb, esconder: '2xl' },
                  { k: 'ped', rotulo: 'Pedágio', tipo: 'brl', valor: (b) => b.k.ped, esconder: '2xl' },
                  { k: 'out', rotulo: 'Outras', tipo: 'brl', valor: (b) => b.k.out, esconder: '2xl' },
                  { k: 'tot', rotulo: 'Custo total', tipo: 'brl', valor: (b) => b.k.tot },
                  { k: 'cpe', rotulo: 'Custo/EXEC', tipo: 'brl', valor: (b) => b.k.custoPorExec, esconder: 'md' },
                  { k: 'cn', rotulo: 'Custo NEXEC', tipo: 'brl', valor: (b) => b.k.custoNexec, esconder: '3xl' },
                  { k: 'rec', rotulo: 'Receita', tipo: 'brl', valor: (b) => b.k.receita, celula: (b) => (b.k.receita ? <span className="font-semibold text-success">{fmtBRL(b.k.receita)}</span> : <span className="text-muted">—</span>) },
                  { k: 'mg', rotulo: 'Margem', tipo: 'brl', valor: (b) => b.k.margem, esconder: 'md', celula: (b) => (b.k.receita ? <span className={b.k.margem >= 0 ? 'text-success' : 'font-semibold text-danger'}>{fmtBRL(b.k.margem)}</span> : <span className="text-muted">—</span>) },
                  { k: 'at', rotulo: 'Meta CI', tipo: 'pct', valor: (b) => b.k.atingimento, esconder: 'xl', celula: (b) => (ok(b.k.atingimento) ? fmtP(b.k.atingimento) : <span className="text-muted">—</span>) },
                  { k: 'ir', rotulo: '', semOrdem: true, celula: (b) => <Button size="sm" variant="ghost" onClick={() => { if (b.sg) setF({ sg: b.sg }); detalharPeriodo(b.faixa.de, b.faixa.ate, b.c); }}><Filter className="h-3.5 w-3.5" /> Filtrar</Button> },
                ]}
                rodape={total ? { ordem: 'Total geral', c: visao === 'segmento' ? 'Total geral' : undefined, rec: fmtBRL(total.receita), mg: fmtBRL(total.margem), total: fmtInt(total.total), exec: fmtInt(total.exec), nexec: fmtInt(total.nexec), tn: fmtP(total.taxaNexec), sal: fmtBRL(total.sal), comb: fmtBRL(total.comb), ped: fmtBRL(total.ped), out: fmtBRL(total.out), tot: fmtBRL(total.tot), cpe: fmtBRL(total.custoPorExec), cn: fmtBRL(total.custoNexec), at: fmtP(total.atingimento) } : undefined}
                alturaMax={720}
              />
            </ChartCard>
          ) : (
            <>
              <section className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                {[
                  ['Total de ordens', fmtInt(bloco.k.total)],
                  ['EXEC', fmtInt(bloco.k.exec)],
                  ['NEXEC · taxa', `${fmtInt(bloco.k.nexec)} · ${fmtP(bloco.k.taxaNexec)}`],
                  ['Custo no período', fmtBRL(bloco.k.tot)],
                  ['Custo por EXEC', fmtBRL(bloco.k.custoPorExec)],
                  ['Atingimento Meta CI', ok(bloco.k.atingimento) ? fmtP(bloco.k.atingimento) : '—'],
                ].map(([r, v], i) => (
                  <div key={r} data-vg-entra className="vg-painel anim-fade-up p-4" style={{ ['--d' as string]: `${i * 50}ms` }}>
                    <p className="text-[12px] font-semibold text-[var(--vg-muted)]">{r}</p>
                    <p className="tabular mt-1 text-[22px] font-[800] tracking-[-0.04em]">{v}</p>
                  </div>
                ))}
              </section>
              <ChartCard title={`${bloco.faixa.rotulo} · ${bloco.c}`} description={`${fmtD(bloco.faixa.de)} a ${fmtD(bloco.faixa.ate)} · ${bloco.gasistas} gasistas`}>
                <TabelaDados
                  numerar
                  linhas={porGasista(bloco.recorte)}
                  chave={(l) => l.chave}
                  colunas={colunasGasista(abertos, alternar, setFicha, mapaFotos)}
                  ordemInicial={{ k: 't', d: -1 }}
                  rodape={rodapeGasistas(porGasista(bloco.recorte))}
                  aberto={abertos}
                  detalhe={(l) => <DetalheGasista gasista={l.g} recorte={bloco.recorte} dados={dados!} f={{ ...f, c: bloco.c }} gran={gran} dia={dia} />}
                  alturaMax={720}
                />
              </ChartCard>
            </>
          )}
        </>
      )}
      <FichaGasista nome={ficha?.g ?? null} linha={ficha ?? undefined} onClose={() => setFicha(null)} />
    </>
  );
}
