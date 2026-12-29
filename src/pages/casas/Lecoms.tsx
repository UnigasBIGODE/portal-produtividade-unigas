import { useState } from 'react';
import { useTitulo } from '@/hooks/queries';
import { fmtD, hoje } from '@/lib/datas';
import { fmtBRL, fmtInt } from '@/lib/utils';
import { ROTULO_REG, ROTULO_SERV } from '@/lib/casas/tipos';
import { finalizado, type LecomCalc } from '@/lib/casas/calculos';
import { TabelaDados } from '@/components/TabelaDados';
import { ChartCard } from '@/components/ChartCard';
import { Badge, Dialog, PageHeader, Pills } from '@/components/ui';
import { BotoesExportar } from '@/pages/habitado/comum';
import { useCas } from './useCas';
import { Cartao, DetalheNota, EstadoCas } from './comum';

export default function LecomsCas() {
  useTitulo('Lecoms · Casas/Ramal');
  const cas = useCas();
  const [ver, setVer] = useState<'abertos' | 'pagos' | 'fora' | 'todos'>('abertos');
  const [aberto, setAberto] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);
  const todos = cas.calc?.lecoms ?? [];
  const f = { abertos: todos.filter((l) => l.c && !finalizado(l.c)), pagos: todos.filter((l) => finalizado(l.c)), fora: todos.filter((l) => !l.c), todos };
  const linhas = f[ver];
  const h = hoje();
  const atrasados = f.abertos.filter((l) => l.c!.vencimento && l.c!.vencimento < h);
  const x = aberto ? todos.find((l) => l.lecom === aberto) : undefined;
  return (
    <>
      <PageHeader eyebrow="Casas/Ramal" title="Lecoms" subtitle="Cada Lecom é uma medição com várias notas. “Finalizado” no controle conta como pago." actions={<BotoesExportar nome="casas-ramal-lecoms" abas={() => [{ nome: 'Lecoms', linhas: linhas.map((l) => ({ Lecom: l.lecom, Abertura: l.c?.abertura ?? '', Segmento: l.c?.segmento ?? '', Serviço: l.c?.servico ?? '', Região: ROTULO_REG[l.c?.reg ?? ''], Etapa: l.c?.etapa ?? '', Responsável: l.c?.responsavel ?? '', Vencimento: l.c?.vencimento ?? '', Status: l.c?.status ?? 'fora do controle', 'Notas (controle)': l.c?.qtd ?? '', 'Valor (controle)': l.c?.valor ?? '', 'Notas (portal)': l.unidades.length, 'Valor (portal)': l.soma })) }]} />} />
      <EstadoCas cas={cas}>
        {cas.calc && (
          <>
            <div className="mb-6 grid gap-4 sm:grid-cols-3">
              <Cartao t="Recebido" v={fmtBRL(cas.calc.recebido)} d={`${f.pagos.length} Lecoms finalizados`} />
              <Cartao t="A receber" v={fmtBRL(cas.calc.aReceber)} d={`${f.abertos.length} Lecoms em andamento`} />
              <Cartao t="Etapa vencida" v={fmtInt(atrasados.length)} d={`${fmtBRL(atrasados.reduce((s, l) => s + (l.c!.valor ?? 0), 0))} em Lecoms com o prazo da etapa vencido`} />
            </div>
            <Pills value={ver} onChange={setVer} className="mb-4" itens={[{ value: 'abertos', label: 'Em andamento', count: f.abertos.length }, { value: 'pagos', label: 'Pagos', count: f.pagos.length }, { value: 'fora', label: 'Fora do controle', count: f.fora.length }, { value: 'todos', label: 'Todos', count: todos.length }]} />
            <ChartCard title={`${fmtInt(linhas.length)} Lecoms`} description="Clique num Lecom para ver as notas.">
              <TabelaDados<LecomCalc>
                linhas={linhas}
                chave={(l) => l.lecom}
                ordemInicial={{ k: 'venc', d: 1 }}
                colunas={[
                  { k: 'lecom', rotulo: 'Lecom', valor: (l) => l.lecom, celula: (l) => <button className="text-left hover:text-brand" onClick={() => setAberto(l.lecom)}><span className="block font-semibold tabular">{l.lecom}</span><span className="block text-[12.5px] text-muted">{l.c ? `${l.c.segmento} · ${ROTULO_REG[l.c.reg]}` : 'não está no controle'}</span></button> },
                  { k: 'etapa', rotulo: 'Etapa', valor: (l) => l.c?.etapa ?? '', celula: (l) => (l.c ? <span className="block max-w-[260px]"><span className="block truncate" title={l.c.etapa}>{l.c.etapa}</span><span className="block text-[12.5px] text-muted">{l.c.responsavel}</span></span> : '—') },
                  { k: 'st', rotulo: 'Status', valor: (l) => l.c?.status ?? '', celula: (l) => <Badge tom={!l.c ? 'warning' : finalizado(l.c) ? 'success' : /ATRAS/i.test(l.c.status) ? 'danger' : 'info'}>{l.c ? (finalizado(l.c) ? 'Pago' : l.c.status) : 'Sem controle'}</Badge> },
                  { k: 'venc', rotulo: 'Vence', valor: (l) => l.c?.vencimento ?? '9999', celula: (l) => <span className={l.c && !finalizado(l.c) && l.c.vencimento && l.c.vencimento < h ? 'font-semibold text-danger' : ''}>{fmtD(l.c?.vencimento ?? null)}</span>, esconder: 'lg' },
                  { k: 'n', rotulo: 'Notas', num: true, valor: (l) => l.unidades.length, celula: (l) => <span title="No portal / no controle">{l.unidades.length} / {l.c?.qtd ?? '—'}</span> },
                  { k: 'v', rotulo: 'Valor', num: true, valor: (l) => l.c?.valor ?? l.soma, celula: (l) => (l.c?.valor != null ? fmtBRL(l.c.valor) : fmtBRL(l.soma)) },
                ]}
              />
            </ChartCard>
          </>
        )}
      </EstadoCas>
      <Dialog open={!!x && !nota} onClose={() => setAberto(null)} size="lg" title={x ? `Lecom ${x.lecom}` : ''} description={x?.c ? `${x.c.segmento} · ${x.c.etapa}` : 'Não está no controle de Lecom'}>
        {x && (
          <div className="space-y-4 text-[14px]">
            <p>Controle: <b>{x.c?.qtd ?? '—'}</b> nota(s), <b>{x.c?.valor != null ? fmtBRL(x.c.valor) : '—'}</b>. Portal: <b>{x.unidades.length}</b> nota(s), <b>{x.unidades.some((u) => u.valor !== null) ? fmtBRL(x.soma) : 'sem valor'}</b>.</p>
            {!x.unidades.length && <p className="text-muted">Nenhuma nota aponta para este Lecom. Em Notas, marque as notas dele e grave o número.</p>}
            <ul className="max-h-[420px] divide-y divide-line overflow-auto">{x.unidades.map((u) => <li key={u.k}><button className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:text-brand" onClick={() => setNota(u.k)}><span className="min-w-0"><b className="tabular">{u.n.nota}</b> · {ROTULO_SERV[u.serv]}<span className="block truncate text-[12.5px] text-muted">{u.n.endereco}</span></span><span className="shrink-0 tabular">{u.valor === null ? '—' : fmtBRL(u.valor)}</span></button></li>)}</ul>
          </div>
        )}
      </Dialog>
      <DetalheNota cas={cas} k={nota} fechar={() => setNota(null)} />
    </>
  );
}
