import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useCom } from '@/context/ComercioContext';
import { api, mensagemErro } from '@/lib/api';
import { fmtD } from '@/lib/datas';
import { fmtDataHora, fmtInt } from '@/lib/utils';
import { abrirCarteira, analisarCarteira, type ArquivoCarteira } from '@/lib/comercio/importar';
import { traduzir } from '@/lib/comercio/calculos';
import { ROTULO_ABA, type ComDados } from '@/lib/comercio/tipos';
import { Aviso, Badge, Button, Card, Field, PageHeader, Select } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacaoCom } from './comum';

export default function ImportarCom() {
  useTitulo('Importar Carteira · Comércio');
  const { bruto, definir, carregando } = useCom();
  const toast = useToast();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [arq, setArq] = useState<ArquivoCarteira | null>(null);
  const [aba, setAba] = useState('');
  const [regioes, setRegioes] = useState<string[] | null>(null);
  const [ocupado, setOcupado] = useState<'lendo' | 'gravando' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const sel = regioes ?? bruto?.regioes ?? ['INTERIOR'];

  const abrir = async (f?: File) => {
    if (!f) return;
    setOcupado('lendo');
    setErro(null);
    setArq(null);
    try {
      const a = await abrirCarteira(f);
      setArq(a);
      setAba(a.sugerida ?? '');
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setOcupado(null);
      if (input.current) input.current.value = '';
    }
  };

  const { an, falha } = useMemo(() => {
    if (!arq || !aba) return { an: null, falha: null };
    try { return { an: analisarCarteira(arq, aba), falha: null }; } catch (e) { return { an: null, falha: mensagemErro(e) }; }
  }, [arq, aba]);

  const r = useMemo(() => {
    if (!an) return null;
    const linhas = an.linhas.filter((l) => sel.includes(l.regiao));
    const ids = new Set(linhas.map((l) => l.id));
    const antes = new Map((bruto?.obras ?? []).map((o) => [o.id, o]));
    const abasLidas = an.abas.map((x) => x.aba);
    const tabela = new Map((bruto?.codigos ?? []).map((c) => [c.cod, c]));
    const semTraducao = new Map<string, number>();
    let ligadas = 0;
    linhas.forEach((l) => {
      const t = traduzir(l.sitCod, tabela);
      if (!t) semTraducao.set(l.sit || '(vazia)', (semTraducao.get(l.sit || '(vazia)') ?? 0) + 1);
      else if (t.etapa === 'LIGACAO' && t.s === 'CONCLUIDO') ligadas++;
    });
    return {
      linhas,
      ligadas,
      novos: linhas.filter((l) => !antes.has(l.id)).length,
      mudaram: linhas.flatMap((l) => { const a = antes.get(l.id); return a && a.sitCod !== l.sitCod ? [{ id: l.id, cliente: l.cliente, de: a.sit, para: l.sit }] : []; }),
      sumiram: (bruto?.obras ?? []).filter((o) => !o.sumiu && !ids.has(o.id) && abasLidas.includes(o.aba) && sel.includes(o.regiao)),
      pendencias: an.pendencias.filter((p) => !p.o || ids.has(p.o)),
      semTraducao: [...semTraducao],
    };
  }, [an, bruto, sel]);

  const abasFaltando = arq ? [!arq.escolaMicro && 'ESCOLA MICRO', !arq.escolaIncentivada && 'ESCOLA INCENTIVADA'].filter(Boolean) : [];
  const atuais = (bruto?.obras ?? []).filter((o) => !o.sumiu).length;
  const encolheu = !!r && atuais > 50 && r.sumiram.length > atuais * 0.2;

  const gravar = async () => {
    if (!an || !r || !arq) return;
    if (encolheu && !window.confirm(`${r.sumiram.length} processos que estão no portal não aparecem neste arquivo. Nada será apagado, mas eles ficarão marcados como "fora da Carteira". Gravar assim mesmo?`)) return;
    setOcupado('gravando');
    setErro(null);
    try {
      const d = await api<ComDados>('comImportar', {
        linhas: r.linhas,
        abas: an.abas.map((x) => x.aba),
        regioes: sel,
        faltando: Object.fromEntries(an.abas.map((x) => [x.aba, x.faltando.map((c) => c.k)])),
        pendencias: r.pendencias,
        arquivo: `${arq.arquivo} › ${aba.trim()}`,
      });
      definir(d);
      const i = d.importacao;
      toast({ tipo: 'sucesso', titulo: 'Carteira importada', descricao: i ? `${i.novos} novos · ${i.atualizados} atualizados · ${i.mudaram} mudaram de situação` : undefined });
      navigate('/comercio');
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setOcupado(null);
    }
  };

  const imp = bruto?.importacao;
  return (
    <>
      <AvisoSimulacaoCom />
      <PageHeader
        eyebrow="Comércio · Administração"
        title="Importar Carteira"
        subtitle="Baixe a planilha “Carteira Porto – Unigás” e solte aqui. Nada é gravado antes de você conferir."
        actions={r && <Button variant="brand" loading={ocupado === 'gravando'} disabled={!r.linhas.length || !!an?.bloqueios.length} onClick={gravar}><Upload className="h-4 w-4" /> Gravar no portal</Button>}
      />
      {imp && <p className="mb-4 text-[13.5px] text-muted">Última importação: {fmtDataHora(imp.em)} por {imp.por} · {imp.novos} novos, {imp.atualizados} atualizados, {imp.mudaram} mudaram de situação, {imp.sumiram} saíram da Carteira</p>}
      <Card className="mb-6 cursor-pointer border-2 border-dashed p-8 text-center transition-colors hover:border-brand/40" onClick={() => !carregando && input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!carregando) abrir(e.dataTransfer.files[0]); }}>
        <FileSpreadsheet className="mx-auto mb-3 h-9 w-9 text-brand" />
        <p className="text-[16px] font-semibold">{ocupado === 'lendo' ? 'Lendo a planilha…' : arq ? arq.arquivo : 'Arraste ou clique para escolher a planilha (.xlsx)'}</p>
        <p className="mt-1 text-[13px] text-muted">São lidas as abas Carteira Geral, Escola Micro e Escola Incentivada.</p>
        <input ref={input} type="file" accept=".xlsx,.xls,.xlsm" hidden onChange={(e) => abrir(e.target.files?.[0])} data-testid="arquivo-carteira" />
      </Card>
      {(erro || falha) && <Aviso className="mb-6">{erro || falha}</Aviso>}
      {arq && (
        <Card className="mb-6 grid gap-5 p-5 md:grid-cols-2">
          <Field label="Aba da Carteira" hint="Há cópias com nome quase igual. A visível já vem escolhida.">
            <Select value={aba} onChange={(e) => setAba(e.target.value)}>
              <option value="">Escolha…</option>
              {arq.candidatas.map((c) => <option key={c.nome} value={c.nome}>{`“${c.nome}” · ${c.visivel ? 'visível' : 'oculta'} · ${fmtInt(c.processos)} processos · até ${c.ultimaCriacao ? fmtD(c.ultimaCriacao) : '?'}`}</option>)}
            </Select>
          </Field>
          {an && (
            <Field label="Regiões que entram no portal" hint="Tirar uma região só esconde os processos dela: nada é apagado.">
              <div className="flex flex-wrap gap-2">
                {an.regioes.map((g) => {
                  const on = sel.includes(g.nome);
                  return (
                    <label key={g.nome} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-[14px] font-medium ${on ? 'border-brand/40 bg-brand/[0.07] text-brand' : 'border-line text-muted'}`}>
                      <input type="checkbox" className="h-4 w-4 accent-[#E30613]" checked={on} onChange={() => setRegioes(on ? sel.filter((y) => y !== g.nome) : [...sel, g.nome])} /> {g.nome} ({fmtInt(g.n)})
                    </label>
                  );
                })}
              </div>
            </Field>
          )}
        </Card>
      )}
      {an && r && (
        <div className="space-y-6">
          {an.bloqueios.map((b) => <Aviso key={b}>{b}</Aviso>)}
          {!!abasFaltando.length && <Aviso tom="warning">Não achei a aba {abasFaltando.join(' nem a ')}. Os processos dela que já estão no portal ficam como estão.</Aviso>}
          {an.abas.filter((x) => x.faltando.some((c) => !c.essencial) || x.desconhecidas.length).map((x) => (
            <Aviso key={x.aba} tom="warning">
              <b>{ROTULO_ABA[x.aba]}:</b>{' '}
              {x.faltando.some((c) => !c.essencial) && <>não achei a(s) coluna(s) {x.faltando.filter((c) => !c.essencial).map((c) => `“${c.nomes[0]}”`).join(', ')}. O que já estava gravado nela(s) fica mantido. </>}
              {!!x.desconhecidas.length && <>Coluna(s) nova(s) ou com outro nome: {x.desconhecidas.map((c) => `“${c}”`).join(', ')}.</>}
            </Aviso>
          ))}
          {encolheu && <Aviso>{fmtInt(r.sumiram.length)} dos {fmtInt(atuais)} processos do portal não estão neste arquivo. Confira se a aba e o arquivo estão certos.</Aviso>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Num n={r.linhas.length} t="processos no arquivo" d={`${fmtInt(r.linhas.length - r.ligadas)} em aberto · ${fmtInt(r.ligadas)} já ligados`} />
            <Num n={r.novos} t="novos" />
            <Num n={r.mudaram.length} t="mudaram de situação" />
            <Num n={r.sumiram.length} t="saíram da Carteira" d="ficam marcados, nada é apagado" />
          </div>
          <Card className="p-5 text-[14px]">
            {an.abas.map((x) => <p key={x.aba}><b>{ROTULO_ABA[x.aba]}</b>: {fmtInt(x.linhas.length)} processos, {fmtInt(x.linhas.filter((l) => sel.includes(l.regiao)).length)} das regiões escolhidas</p>)}
          </Card>
          {!!r.semTraducao.length && <Lista t={`Códigos sem etapa definida (${r.semTraducao.length})`} d="Esses processos entram como “Código a confirmar”. Defina a etapa em Códigos da Comgás." itens={r.semTraducao.map(([s, n]) => <>{s} <Badge>{n}</Badge></>)} />}
          {!!r.mudaram.length && <Lista t={`Mudaram de situação (${r.mudaram.length})`} itens={r.mudaram.map((m) => <><b>{m.id}</b> {m.cliente}<span className="block text-muted">{m.de} → {m.para}</span></>)} />}
          {!!r.sumiram.length && <Lista t={`Saíram da Carteira (${r.sumiram.length})`} itens={r.sumiram.map((o) => <><b>{o.id}</b> {o.cliente}<span className="block text-muted">{o.sit}</span></>)} />}
          {!!r.pendencias.length && <Lista t={`A confirmar (${r.pendencias.length})`} d="O que ficou em dúvida não foi inventado: fica vazio e editável." itens={r.pendencias.map((p) => <>{p.texto}{p.detalhe && <span className="block text-muted">{p.detalhe}</span>}</>)} />}
        </div>
      )}
    </>
  );
}

const Num = ({ n, t, d }: { n: number; t: string; d?: string }) => <Card className="p-5"><p className="text-[28px] font-bold tabular">{fmtInt(n)}</p><p className="text-[14px] font-semibold">{t}</p>{d && <p className="text-[12.5px] text-muted">{d}</p>}</Card>;
const Lista = ({ t, d, itens }: { t: string; d?: string; itens: ReactNode[] }) => (
  <Card className="p-5">
    <p className="text-[15px] font-semibold">{t}</p>
    {d && <p className="text-[13px] text-muted">{d}</p>}
    <ul className="mt-3 max-h-72 divide-y divide-line overflow-auto text-[13.5px]">{itens.map((i, k) => <li key={k} className="py-2">{i}</li>)}</ul>
  </Card>
);
