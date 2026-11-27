import { useMemo, useState } from 'react';
import { Filter } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useFiltros } from '@/context/FiltrosContext';
import { useGasistas, useTitulo } from '@/hooks/queries';
import { calcular, janela, porGasista, resumir, type LinhaGasista, type Recorte, type Resumo } from '@/lib/motor';
import { faixas, fmtD, resolverGran, ROTULO_GRAN, type Faixa } from '@/lib/datas';
import { fmtBRL, fmtInt, fmtP, ok } from '@/lib/utils';
import { mensagemErro } from '@/lib/api';
import { Button, Card, ErrorState, PageHeader, Pills } from '@/components/ui';
import { FiltrosGlobais } from '@/components/FiltrosGlobais';
import { ChartCard } from '@/components/ChartCard';
import { TabelaDados } from '@/components/TabelaDados';
import { DetalheGasista } from '@/components/DetalheGasista';
import { FichaGasista } from '@/components/FichaGasista';
import { SeletorGran } from './VisaoGeral';
import { colunasGasista, rodapeGasistas, TagsContrato } from './Gasistas';
import { CONTRATOS, type Contrato } from '@/lib/types';

interface Bloco {
  chave: string;
  faixa: Faixa;
  c: Contrato;
  ordem: number;
  recorte: Recorte;
  k: Resumo;
  gasistas: number;
}

export default function Comparativo() {
  useTitulo('Contrato × período');
  const { config, usuario } = useAuth();
  const { f, w, gran, setGran, dados, erro, recarregar, detalharPeriodo } = useFiltros();
  const fotos = useGasistas();
  const [aba, setAba] = useState('todos');
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [ficha, setFicha] = useState<LinhaGasista | null>(null);
  const dia = config?.cicloDia ?? 16;
  const g = resolverGran(gran, w.de, w.ate);
  const contratos = (usuario?.contratos ?? CONTRATOS) as Contrato[];

  const blocos = useMemo(() => {
    if (!dados) return [];
    const out: Bloco[] = [];
    faixas(w.de, w.ate, g, dia).forEach((fx, i) => {
      contratos.forEach((c, j) => {
        const r = calcular(dados, { ...f, c }, janela(fx.de, fx.ate));
        out.push({ chave: `${fx.chave}|${c}`, faixa: fx, c, ordem: i * 2 + j, recorte: r, k: resumir(r), gasistas: new Set([...r.nf.map((n) => n.g), ...r.custos.map((x) => x.g)]).size });
      });
    });
    return out;
  }, [dados, f, w, g, dia, contratos]);
  const total = useMemo(() => (dados ? resumir(calcular(dados, { ...f, c: 'all' }, w)) : null), [dados, f, w]);
  const bloco = blocos.find((b) => b.chave === aba);
  const mapaFotos = useMemo(() => new Map((fotos.data ?? []).map((x) => [x.nome, x.foto])), [fotos.data]);
  const alternar = (k: string) => setAbertos((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  return (
    <>
      <PageHeader eyebrow="Comparativo" title="Contrato × período" subtitle={`INTERIOR e VALE por ${ROTULO_GRAN[g]}, de ${fmtD(w.de)} a ${fmtD(w.ate)}`} actions={<SeletorGran valor={gran} onChange={setGran} de={w.de} ate={w.ate} />} />
      <div className="mb-6"><FiltrosGlobais /></div>
      {erro && !dados ? (
        <Card><ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} /></Card>
      ) : (
        <>
          {blocos.length <= 24 && blocos.length > 0 && (
            <Pills
              className="mb-4 flex-wrap"
              value={bloco ? aba : 'todos'}
              onChange={setAba}
              label="Blocos"
              itens={[{ value: 'todos', label: 'Consolidado' }, ...blocos.map((b) => ({ value: b.chave, label: `${b.faixa.rotulo} · ${b.c}` }))]}
            />
          )}
          {!bloco ? (
            <ChartCard title="Consolidado financeiro e operacional" description={`Uma linha por ${ROTULO_GRAN[g]} e contrato · sempre os dois contratos, os demais filtros valem`} carregando={!dados}>
              <TabelaDados
                linhas={blocos}
                chave={(b) => b.chave}
                ordemInicial={{ k: 'ordem', d: 1 }}
                colunas={[
                  { k: 'ordem', rotulo: 'Período', valor: (b) => b.ordem, celula: (b) => <b>{b.faixa.rotulo}</b> },
                  { k: 'c', rotulo: 'Contrato', celula: (b) => <TagsContrato v={b.c} /> },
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
                  { k: 'cn', rotulo: 'Custo NEXEC', tipo: 'brl', valor: (b) => b.k.custoNexec, esconder: 'xl' },
                  { k: 'at', rotulo: 'Meta CI', tipo: 'pct', valor: (b) => b.k.atingimento, esconder: 'xl', celula: (b) => (ok(b.k.atingimento) ? fmtP(b.k.atingimento) : <span className="text-muted">—</span>) },
                  { k: 'ir', rotulo: '', semOrdem: true, celula: (b) => <Button size="sm" variant="ghost" onClick={() => detalharPeriodo(b.faixa.de, b.faixa.ate, b.c)}><Filter className="h-3.5 w-3.5" /> Filtrar</Button> },
                ]}
                rodape={total ? { ordem: 'Total geral', total: fmtInt(total.total), exec: fmtInt(total.exec), nexec: fmtInt(total.nexec), tn: fmtP(total.taxaNexec), sal: fmtBRL(total.sal), comb: fmtBRL(total.comb), ped: fmtBRL(total.ped), out: fmtBRL(total.out), tot: fmtBRL(total.tot), cpe: fmtBRL(total.custoPorExec), cn: fmtBRL(total.custoNexec), at: fmtP(total.atingimento) } : undefined}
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
