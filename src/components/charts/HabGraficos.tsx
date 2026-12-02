/** Gráficos do Habitado, no mesmo padrão visual dos gráficos do portal. */
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtBRL, fmtBRLCurto, fmtInt, fmtP } from '@/lib/utils';
import { nomeMeta, type LigacaoMes } from '@/lib/habitado/calculos';

const BRAND = 'rgb(var(--brand))';
const MUTED = 'rgb(var(--muted))';
const GRID = 'rgb(var(--chart-grid))';
const CINZA_FORTE = 'rgb(var(--chart-hi))';
const CINZA = 'rgb(var(--chart-lo))';
const eixo = { stroke: MUTED, tick: { fill: MUTED, fontSize: 12 }, tickLine: false, axisLine: false } as const;
const legenda = (v: string) => <span className="text-[12px] text-muted">{v}</span>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Dica({ active, payload, label, formatar, rodape }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="max-w-[300px] rounded-xl border border-line bg-card/95 px-3 py-2 text-[12px] shadow-pop backdrop-blur">
      <p className="mb-1 font-semibold text-fg">{label}</p>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="tabular font-semibold text-fg">{p.value === null || p.value === undefined ? '—' : formatar ? formatar(p.value, p.dataKey) : fmtInt(p.value)}</span>
        </p>
      ))}
      {rodape && <p className="mt-1 border-t border-line pt-1 text-muted">{rodape(payload[0]?.payload)}</p>}
    </div>
  );
}

export function LigacoesMesChart({ pontos, mesAtivo, onClick }: { pontos: LigacaoMes[]; mesAtivo: string; onClick?: (mes: string) => void }) {
  const est = pontos.some((p) => p.rotuloMeta === 'EST');
  const dados = pontos.map((p) => ({ ...p, prog: p.progCrono ?? p.programado }));
  return (
    <div className="h-[300px]" role="img" aria-label="Ligações por mês contra a meta">
      <ResponsiveContainer>
        <ComposedChart data={dados} margin={{ top: 10, right: 6, left: -10, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="rotulo" {...eixo} />
          <YAxis {...eixo} />
          <Tooltip
            cursor={{ fill: 'rgb(var(--fg) / 0.04)' }}
            content={<Dica rodape={(x: LigacaoMes & { prog: number }) => (x.bp ? `Programado = ${fmtP((x.prog / x.bp) * 100)} do ${nomeMeta(x.rotuloMeta)} · realizado vem dos lançamentos no portal` : 'Sem meta no cronograma')} />}
          />
          <Legend formatter={legenda} iconType="circle" iconSize={8} />
          <Bar dataKey="prog" name="Programado (cronograma)" fill={CINZA} radius={[5, 5, 0, 0]} maxBarSize={30} cursor="pointer" onClick={(d: { mes?: string }) => d.mes && onClick?.(d.mes)}>
            {dados.map((p) => <Cell key={p.mes} fill={p.mes === mesAtivo ? CINZA_FORTE : CINZA} />)}
          </Bar>
          <Bar dataKey="lancado" name="Realizado (lançado no portal)" fill={BRAND} radius={[5, 5, 0, 0]} maxBarSize={30} />
          <Line dataKey="bp" name={est ? 'Meta Comgás (BP / EST estimativa)' : 'BP Comgás'} stroke={MUTED} strokeDasharray="5 4" strokeWidth={2} dot={false} connectNulls />
          <Line dataKey="meta" name="Meta Unigás (+15%)" stroke={BRAND} strokeWidth={2} dot={{ r: 3, fill: 'rgb(var(--card))', stroke: BRAND, strokeWidth: 2 }} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface PontoBM {
  chave: string;
  rotulo: string;
  qtd: number;
  valor: number;
}

export function BMsEtapaChart({ pontos, comValor, onClick }: { pontos: PontoBM[]; comValor: boolean; onClick?: (k: string) => void }) {
  return (
    <div className="h-[300px]" role="img" aria-label="BMs por etapa">
      <ResponsiveContainer>
        <BarChart data={pontos} margin={{ top: 10, right: 6, left: comValor ? 10 : -10, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="rotulo" {...eixo} interval={0} tick={{ fill: MUTED, fontSize: 11 }} />
          <YAxis yAxisId="q" {...eixo} allowDecimals={false} />
          {comValor && <YAxis yAxisId="v" orientation="right" {...eixo} tickFormatter={(v) => fmtBRLCurto(v)} width={64} />}
          <Tooltip cursor={{ fill: 'rgb(var(--fg) / 0.04)' }} content={<Dica formatar={(v: number, k: string) => (k === 'valor' ? fmtBRL(v) : fmtInt(v))} />} />
          <Legend formatter={legenda} iconType="circle" iconSize={8} />
          <Bar yAxisId="q" dataKey="qtd" name="BMs" fill={CINZA_FORTE} radius={[5, 5, 0, 0]} maxBarSize={34} cursor="pointer" onClick={(d: { chave?: string }) => d.chave && onClick?.(d.chave)} />
          {comValor && <Bar yAxisId="v" dataKey="valor" name="Realizado (R$)" fill={BRAND} radius={[5, 5, 0, 0]} maxBarSize={34} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarrasSimples({ pontos, nome, cor = BRAND, sufixo = '', altura = 300, onClick }: { pontos: { chave: string; rotulo: string; v: number }[]; nome: string; cor?: string; sufixo?: string; altura?: number; onClick?: (k: string) => void }) {
  return (
    <div style={{ height: Math.max(altura, pontos.length * 30 + 40) }} role="img" aria-label={nome}>
      <ResponsiveContainer>
        <BarChart data={pontos} layout="vertical" margin={{ top: 0, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis type="number" {...eixo} domain={sufixo === '%' ? [0, 100] : undefined} />
          <YAxis type="category" dataKey="rotulo" {...eixo} width={200} tick={{ fill: MUTED, fontSize: 11.5 }} />
          <Tooltip cursor={{ fill: 'rgb(var(--fg) / 0.04)' }} content={<Dica formatar={(v: number) => (sufixo === '%' ? fmtP(v) : fmtInt(v))} />} />
          <Bar dataKey="v" name={nome} fill={cor} radius={[0, 5, 5, 0]} maxBarSize={18} cursor={onClick ? 'pointer' : undefined} onClick={(d: { chave?: string }) => d.chave && onClick?.(d.chave)} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
