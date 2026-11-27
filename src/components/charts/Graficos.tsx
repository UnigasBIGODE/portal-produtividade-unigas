/**
 * Gráficos (Recharts) no padrão do portal: barras em cinza (EXEC) com o destaque
 * em vermelho Unigás (NEXEC). Clique nas barras para filtrar o painel.
 */
import { useId } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Faixa } from '@/lib/datas';
import { fmtD } from '@/lib/datas';
import type { Grupo, LinhaGasista } from '@/lib/motor';
import { maior } from '@/lib/motor';
import { fmtBRL, fmtBRLCurto, fmtInt, fmtP, ok } from '@/lib/utils';

export type Modo = 'v' | 'p';
const BRAND = 'rgb(var(--brand))';
const BRAND_SUAVE = 'rgb(var(--brand) / 0.45)';
const MUTED = 'rgb(var(--muted))';
const GRID = 'rgb(var(--chart-grid))';
const CINZA_FORTE = 'rgb(var(--chart-hi))';
const CINZA = 'rgb(var(--chart-lo))';
const eixo = { stroke: MUTED, tick: { fill: MUTED, fontSize: 12 }, tickLine: false, axisLine: false } as const;
const pct = (v: number, t: number) => (t ? Math.round((v / t) * 1000) / 10 : 0);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Dica({ active, payload, label, formatar, titulo, rodape }: any) {
  if (!active || !payload?.length) return null;
  const tit = titulo ? titulo(label, payload) : label;
  return (
    <div className="anim-scale-in max-w-[320px] rounded-xl border border-line bg-card/95 px-3 py-2 text-[12px] shadow-pop backdrop-blur">
      {tit !== undefined && <p className="mb-1 font-semibold text-fg">{tit}</p>}
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any) => (
        <p key={p.dataKey ?? p.name} className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color?.startsWith('url') ? CINZA_FORTE : p.color }} />
          {p.name}: <span className="tabular font-semibold text-fg">{formatar ? formatar(p.value, p.dataKey) : p.value}</span>
        </p>
      ))}
      {rodape && <p className="mt-1 border-t border-line pt-1 text-muted">{rodape(payload[0]?.payload)}</p>}
    </div>
  );
}
const legenda = (v: string) => <span className="text-[12px] text-muted">{v}</span>;
function Gradiente({ id, vertical = true }: { id: string; vertical?: boolean }) {
  return (
    <linearGradient id={id} x1="0" y1={vertical ? '1' : '0'} x2={vertical ? '0' : '1'} y2="0">
      <stop offset="0%" stopColor="rgb(var(--chart-lo))" />
      <stop offset="100%" stopColor="rgb(var(--chart-hi))" />
    </linearGradient>
  );
}

// ---------------------------------------------------------------- evolução por período e contrato

export interface PontoEvolucao {
  faixa: Faixa;
  INTERIOR: { e: number; n: number };
  VALE: { e: number; n: number };
}

export function EvolucaoChart({ pontos, modo, contratos, onClick }: { pontos: PontoEvolucao[]; modo: Modo; contratos: string[]; onClick?: (f: Faixa, contrato: string) => void }) {
  const g = useId().replace(/:/g, '');
  const dados = pontos.map((p) => {
    const ti = p.INTERIOR.e + p.INTERIOR.n, tv = p.VALE.e + p.VALE.n;
    return {
      rotulo: p.faixa.rotulo,
      faixa: p.faixa,
      ie: modo === 'p' ? pct(p.INTERIOR.e, ti) : p.INTERIOR.e,
      in: modo === 'p' ? pct(p.INTERIOR.n, ti) : p.INTERIOR.n,
      ve: modo === 'p' ? pct(p.VALE.e, tv) : p.VALE.e,
      vn: modo === 'p' ? pct(p.VALE.n, tv) : p.VALE.n,
      ti,
      tv,
    };
  });
  const clique = (c: string) => (d: { faixa?: Faixa }) => d.faixa && onClick?.(d.faixa, c);
  const fmt = (v: number) => (modo === 'p' ? fmtP(v) : fmtInt(v));
  const comI = contratos.includes('INTERIOR'), comV = contratos.includes('VALE');
  return (
    <div className="h-[300px]" role="img" aria-label="Notas EXEC e NEXEC por período, separadas por contrato">
      <ResponsiveContainer>
        <BarChart data={dados} margin={{ top: 10, right: 4, left: -14, bottom: 0 }} barGap={4}>
          <defs><Gradiente id={g} /></defs>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="rotulo" {...eixo} interval="preserveStartEnd" minTickGap={8} />
          <YAxis allowDecimals={false} {...eixo} domain={modo === 'p' ? [0, 100] : [0, 'auto']} unit={modo === 'p' ? '%' : ''} />
          <Tooltip
            cursor={{ fill: 'rgb(var(--fg) / 0.04)' }}
            content={
              <Dica
                formatar={fmt}
                titulo={(_l: string, p: { payload: { faixa: Faixa } }[]) => {
                  const f = p[0]?.payload.faixa;
                  return f ? (f.de === f.ate ? fmtD(f.de) : `${fmtD(f.de)} a ${fmtD(f.ate)}`) : '';
                }}
                rodape={(x: { ti: number; tv: number }) => `INTERIOR ${fmtInt(x.ti)} · VALE ${fmtInt(x.tv)} notas`}
              />
            }
          />
          <Legend formatter={legenda} iconType="circle" iconSize={8} />
          {comI && <Bar dataKey="ie" name="INTERIOR · EXEC" stackId="i" fill={`url(#${g})`} cursor="pointer" onClick={clique('INTERIOR')} maxBarSize={30} animationDuration={900} />}
          {comI && <Bar dataKey="in" name="INTERIOR · NEXEC" stackId="i" fill={BRAND} radius={[5, 5, 0, 0]} cursor="pointer" onClick={clique('INTERIOR')} maxBarSize={30} animationDuration={900} />}
          {comV && <Bar dataKey="ve" name="VALE · EXEC" stackId="v" fill={CINZA} cursor="pointer" onClick={clique('VALE')} maxBarSize={30} animationDuration={900} />}
          {comV && <Bar dataKey="vn" name="VALE · NEXEC" stackId="v" fill={BRAND_SUAVE} radius={[5, 5, 0, 0]} cursor="pointer" onClick={clique('VALE')} maxBarSize={30} animationDuration={900} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------- composição de custos

type AggCusto = Record<string, { sal: number; comb: number; ped: number; out: number; tot: number; e: number }>;
export function CustosChart({ agg, modo, contratos, ativo, onClick }: { agg: AggCusto; modo: Modo; contratos: string[]; ativo: string; onClick?: (c: string) => void }) {
  const dados = contratos.map((c) => {
    const a = agg[c];
    const v = (x: number) => (modo === 'p' ? pct(x, a.tot) : Math.round(x * 100) / 100);
    return { contrato: c, sal: v(a.sal), comb: v(a.comb), ped: v(a.ped), out: v(a.out), tot: a.tot, cpe: a.e ? a.tot / a.e : NaN };
  });
  const partes: [string, string, string][] = [
    ['sal', 'Salário / Encargos', 'rgb(var(--chart-hi))'],
    ['comb', 'Combustível', 'rgb(var(--chart-hi) / 0.7)'],
    ['ped', 'Pedágio', 'rgb(var(--chart-hi) / 0.45)'],
    ['out', 'Outras despesas', 'rgb(var(--chart-lo))'],
  ];
  return (
    <div className="h-[300px]" role="img" aria-label="Composição dos custos operacionais por contrato">
      <ResponsiveContainer>
        <BarChart data={dados} margin={{ top: 10, right: 4, left: modo === 'p' ? -14 : 6, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="contrato" {...eixo} />
          <YAxis {...eixo} tickFormatter={(v) => (modo === 'p' ? `${v}%` : fmtBRLCurto(v))} domain={modo === 'p' ? [0, 100] : [0, 'auto']} width={modo === 'p' ? 50 : 70} />
          <Tooltip
            cursor={{ fill: 'rgb(var(--fg) / 0.04)' }}
            content={<Dica formatar={(v: number) => (modo === 'p' ? fmtP(v) : fmtBRL(v))} rodape={(x: { tot: number; cpe: number }) => `Total ${fmtBRL(x.tot)} · custo por EXEC ${fmtBRL(x.cpe)}`} />}
          />
          <Legend formatter={legenda} iconType="circle" iconSize={8} />
          {partes.map(([k, nome, cor], i) => (
            <Bar key={k} dataKey={k} name={nome} stackId="a" fill={cor} radius={i === 3 ? [6, 6, 0, 0] : 0} maxBarSize={80} cursor="pointer" onClick={(d: { contrato?: string }) => d.contrato && onClick?.(d.contrato)} animationDuration={900}>
              {dados.map((d) => <Cell key={d.contrato} fillOpacity={ativo !== 'all' && ativo !== d.contrato ? 0.3 : 1} />)}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------- eficiência vs custo por gasista

export function EficienciaChart({ linhas, modo, linha, ativo, onClick }: { linhas: LinhaGasista[]; modo: Modo; linha: 'custo' | 'meta'; ativo: string | null; onClick?: (g: string) => void }) {
  const g = useId().replace(/:/g, '');
  const dados = linhas.map((r) => ({
    nome: r.g,
    e: modo === 'p' ? pct(r.e, r.t) : r.e,
    n: modo === 'p' ? pct(r.n, r.t) : r.n,
    cpe: ok(r.cpe) ? Math.round(r.cpe * 100) / 100 : null,
    meta: r.meta ? (modo === 'p' ? Math.round(r.at * 10) / 10 : Math.round(r.meta)) : null,
    r,
  }));
  const altura = 360;
  return (
    <div style={{ height: altura }} role="img" aria-label="Notas EXEC e NEXEC por gasista com o custo por nota executada">
      <ResponsiveContainer>
        <ComposedChart data={dados} margin={{ top: 10, right: 6, left: -12, bottom: 0 }}>
          <defs><Gradiente id={g} /></defs>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="nome" {...eixo} interval={0} angle={-35} textAnchor="end" height={86} tick={{ fill: MUTED, fontSize: 11 }} tickFormatter={(v: string) => (v.length > 18 ? v.slice(0, 17) + '…' : v)} />
          <YAxis yAxisId="q" allowDecimals={false} {...eixo} domain={modo === 'p' && linha === 'custo' ? [0, 100] : [0, 'auto']} unit={modo === 'p' ? '%' : ''} />
          {linha === 'custo' && <YAxis yAxisId="r" orientation="right" {...eixo} tickFormatter={(v) => fmtBRLCurto(v)} width={64} />}
          <Tooltip
            cursor={{ fill: 'rgb(var(--fg) / 0.04)' }}
            content={
              <Dica
                formatar={(v: number | null, k: string) => (v === null ? 'sem dado' : k === 'cpe' ? fmtBRL(v) : modo === 'p' ? fmtP(v) : fmtInt(v))}
                rodape={(x: { r: LinhaGasista }) => `Total ${fmtInt(x.r.t)} · custo ${fmtBRL(x.r.tot)} · ${x.r.contratos}`}
              />
            }
          />
          <Legend formatter={legenda} iconType="circle" iconSize={8} />
          <Bar yAxisId="q" dataKey="e" name="EXEC" stackId="a" fill={`url(#${g})`} maxBarSize={30} cursor="pointer" onClick={(d: { nome?: string }) => d.nome && onClick?.(d.nome)} animationDuration={900}>
            {dados.map((d) => <Cell key={d.nome} fillOpacity={ativo && ativo !== d.nome ? 0.3 : 1} />)}
          </Bar>
          <Bar yAxisId="q" dataKey="n" name="NEXEC" stackId="a" fill={BRAND} radius={[5, 5, 0, 0]} maxBarSize={30} cursor="pointer" onClick={(d: { nome?: string }) => d.nome && onClick?.(d.nome)} animationDuration={900}>
            {dados.map((d) => <Cell key={d.nome} fillOpacity={ativo && ativo !== d.nome ? 0.3 : 1} />)}
          </Bar>
          {linha === 'custo' ? (
            <Line yAxisId="r" dataKey="cpe" name="Custo por EXEC" stroke="rgb(var(--fg))" strokeWidth={2} dot={{ r: 3.5, fill: 'rgb(var(--card))', stroke: 'rgb(var(--fg))', strokeWidth: 2 }} connectNulls animationBegin={300} animationDuration={1300} />
          ) : (
            <Line yAxisId="q" dataKey="meta" name={modo === 'p' ? 'Atingimento da meta' : 'Meta CI'} stroke="rgb(var(--warning))" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, fill: 'rgb(var(--warning))' }} connectNulls animationBegin={300} animationDuration={1300} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------- barras horizontais (seguimento, municípios, tipos)

export function BarrasHorizontais({ grupos, modo, ativo, onClick, rotulo }: { grupos: Grupo[]; modo: Modo; ativo: string | null; onClick?: (k: string) => void; rotulo: string }) {
  const g = useId().replace(/:/g, '');
  const dados = grupos.map((x) => ({ chave: x.chave, e: modo === 'p' ? pct(x.e, x.t) : x.e, n: modo === 'p' ? pct(x.n, x.t) : x.n, x }));
  const altura = Math.max(220, dados.length * 30 + 60);
  return (
    <div style={{ height: altura }} role="img" aria-label={rotulo}>
      <ResponsiveContainer>
        <BarChart data={dados} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barSize={16}>
          <defs><Gradiente id={g} vertical={false} /></defs>
          <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} {...eixo} domain={modo === 'p' ? [0, 100] : [0, 'auto']} unit={modo === 'p' ? '%' : ''} />
          <YAxis type="category" dataKey="chave" width={150} {...eixo} tick={{ fill: 'rgb(var(--fg))', fontSize: 11.5 }} tickFormatter={(v: string) => (v.length > 22 ? v.slice(0, 21) + '…' : v)} />
          <Tooltip
            cursor={{ fill: 'rgb(var(--fg) / 0.04)' }}
            content={
              <Dica
                formatar={(v: number) => (modo === 'p' ? fmtP(v) : fmtInt(v))}
                rodape={(d: { x: Grupo }) => {
                  const m = maior(d.x.motivos);
                  return `Total ${fmtInt(d.x.t)} · NEXEC ${fmtP(d.x.pn)}${m ? ` · ${m[0]}` : ''}`;
                }}
              />
            }
          />
          <Legend formatter={legenda} iconType="circle" iconSize={8} />
          <Bar dataKey="e" name="EXEC" stackId="a" fill={`url(#${g})`} cursor="pointer" onClick={(d: { chave?: string }) => d.chave && onClick?.(d.chave)} animationDuration={900}>
            {dados.map((d) => <Cell key={d.chave} fillOpacity={ativo && ativo !== d.chave ? 0.3 : 1} />)}
          </Bar>
          <Bar dataKey="n" name="NEXEC" stackId="a" fill={BRAND} radius={[0, 6, 6, 0]} cursor="pointer" onClick={(d: { chave?: string }) => d.chave && onClick?.(d.chave)} animationDuration={900}>
            {dados.map((d) => <Cell key={d.chave} fillOpacity={ativo && ativo !== d.chave ? 0.3 : 1} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------- receita x custo por segmento

export interface PontoResultado {
  chave: string;
  receita: number;
  custo: number;
  margem: number;
  exec: number;
  semPreco: number;
}

export function ResultadoChart({ pontos, ativo, onClick }: { pontos: PontoResultado[]; ativo: string | null; onClick?: (k: string) => void }) {
  const g = useId().replace(/:/g, '');
  return (
    <div className="h-[300px]" role="img" aria-label="Receita, custo e margem por segmento">
      <ResponsiveContainer>
        <ComposedChart data={pontos} margin={{ top: 10, right: 6, left: 6, bottom: 0 }} barGap={4}>
          <defs><Gradiente id={g} /></defs>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="chave" {...eixo} interval={0} tickFormatter={(v: string) => (v.length > 14 ? v.slice(0, 13) + '…' : v)} />
          <YAxis {...eixo} tickFormatter={(v) => fmtBRLCurto(v)} width={70} />
          <Tooltip
            cursor={{ fill: 'rgb(var(--fg) / 0.04)' }}
            content={
              <Dica
                formatar={(v: number) => fmtBRL(v)}
                rodape={(x: PontoResultado) => `Margem ${x.receita ? fmtP((x.margem / x.receita) * 100) : '—'} · ${fmtInt(x.exec)} EXEC${x.semPreco ? ` · ${fmtInt(x.semPreco)} sem preço` : ''}`}
              />
            }
          />
          <Legend formatter={legenda} iconType="circle" iconSize={8} />
          <Bar dataKey="receita" name="Receita (EXEC)" fill={BRAND} radius={[5, 5, 0, 0]} maxBarSize={34} cursor="pointer" onClick={(d: { chave?: string }) => d.chave && onClick?.(d.chave)} animationDuration={900}>
            {pontos.map((d) => <Cell key={d.chave} fillOpacity={ativo && ativo !== d.chave ? 0.3 : 1} />)}
          </Bar>
          <Bar dataKey="custo" name="Custo rateado" fill={`url(#${g})`} radius={[5, 5, 0, 0]} maxBarSize={34} cursor="pointer" onClick={(d: { chave?: string }) => d.chave && onClick?.(d.chave)} animationDuration={900}>
            {pontos.map((d) => <Cell key={d.chave} fillOpacity={ativo && ativo !== d.chave ? 0.3 : 1} />)}
          </Bar>
          <Line dataKey="margem" name="Margem" stroke="rgb(var(--success))" strokeWidth={2} dot={{ r: 3.5, fill: 'rgb(var(--card))', stroke: 'rgb(var(--success))', strokeWidth: 2 }} animationBegin={300} animationDuration={1300} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
