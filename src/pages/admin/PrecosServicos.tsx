import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileText, Search, Upload, X } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useFiltros } from '@/context/FiltrosContext';
import { chaveTipo, criarPrecoServico, ehServico, lerServicos } from '@/lib/precos';
import { lerAditivo, type Aditivo } from '@/lib/aditivo';
import { fmtD } from '@/lib/datas';
import { fmtBRL, fmtInt, lerNumeroBR } from '@/lib/utils';
import type { Contrato, Preco } from '@/lib/types';
import { Aviso, Badge, Button, Card, CardHeader, EmptyState, Input, Pills, Select } from '@/components/ui';
import { useToast } from '@/components/Toast';

const num2 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Preços por serviço executado (tabela do aditivo) e receita do período por serviço. */
export function PrecosServicos({ precos }: { precos: Preco[] }) {
  const { w, dados } = useFiltros();
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [aditivos, setAditivos] = useState<Aditivo[]>([]);
  const [lendo, setLendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [busca, setBusca] = useState('');
  const [ver, setVer] = useState<'exec' | 'sem' | 'todos'>('exec');
  const servicos = useMemo(() => precos.filter(ehServico), [precos]);

  const linhas = useMemo(() => {
    const preco = criarPrecoServico(servicos);
    const m = new Map<string, { nome: string; cod: string; qtd: number; notas: number; receita: number; semPreco: number; interior: number; vale: number }>();
    const pega = (nome: string) => {
      const k = chaveTipo(nome);
      return m.get(k) ?? m.set(k, { nome, cod: '', qtd: 0, notas: 0, receita: 0, semPreco: 0, interior: NaN, vale: NaN }).get(k)!;
    };
    for (const n of dados?.notas ?? []) {
      if (n.s !== 'EXEC' || n.d < w.de || n.d > w.ate) continue;
      for (const [d, q] of lerServicos(n.sv)) {
        const x = pega(d);
        const p = preco(d, n.c, n.d);
        x.qtd += q;
        x.notas++;
        if (isNaN(p)) x.semPreco += q;
        else x.receita += q * p;
      }
    }
    for (const p of servicos) {
      const x = pega(p.tipo);
      x.cod ||= p.cod ?? '';
    }
    const hoje = w.ate;
    m.forEach((x) => {
      x.interior = preco(x.nome, 'INTERIOR', hoje);
      x.vale = preco(x.nome, 'VALE', hoje);
    });
    return [...m.values()].sort((a, b) => b.qtd - a.qtd || a.nome.localeCompare(b.nome));
  }, [dados, w, servicos]);

  const comServicos = (dados?.notas ?? []).some((n) => n.sv);
  const t = chaveTipo(busca);
  const vis = linhas.filter((x) => (ver === 'todos' || (ver === 'exec' ? x.qtd > 0 : x.semPreco > 0 || (x.qtd > 0 && isNaN(x.interior) && isNaN(x.vale)))) && (!t || chaveTipo(`${x.nome} ${x.cod}`).includes(t)));
  const semPreco = linhas.filter((x) => x.semPreco > 0);
  const receita = linhas.reduce((s, x) => s + x.receita, 0);

  const abrir = async (fs: FileList | null) => {
    if (!fs?.length) return;
    setLendo(true);
    try {
      const lidos = await Promise.all([...fs].map(lerAditivo));
      setAditivos((a) => [...a, ...lidos]);
      lidos.filter((x) => !x.itens.length).forEach((x) => toast({ tipo: 'erro', titulo: `Nenhum preço encontrado em ${x.arquivo}`, descricao: 'O PDF precisa ter a "TABELA DE PREÇO" com código SAP, serviço, unidade e valor.' }));
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não consegui ler o PDF', descricao: mensagemErro(e) });
    } finally {
      setLendo(false);
      if (input.current) input.current.value = '';
    }
  };

  const atualizarCache = async () => {
    await qc.invalidateQueries({ queryKey: ['precos'] });
    await qc.invalidateQueries({ queryKey: ['dados'] });
  };

  const gravar = async () => {
    setGravando(true);
    try {
      let novas = 0, atualizadas = 0;
      for (const a of aditivos) {
        const r = await api<{ novas: number; atualizadas: number }>('importarPrecos', {
          linhas: a.itens.map((i) => ({ tipo: i.desc, cod: i.cod, valor: i.valor, contrato: a.contrato ?? '', inicio: a.inicio, fim: '', base: 'SERVICO' })),
        });
        novas += r.novas;
        atualizadas += r.atualizadas;
      }
      await atualizarCache();
      toast({ tipo: 'sucesso', titulo: 'Tabela do aditivo gravada', descricao: `${novas} preços novos · ${atualizadas} atualizados. A receita já usa os valores.` });
      setAditivos([]);
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível gravar', descricao: mensagemErro(e) });
    } finally {
      setGravando(false);
    }
  };

  const definir = async (nome: string, valor: number) => {
    try {
      await api('salvarPrecos', { salvar: [{ tipo: nome, valor, contrato: '', inicio: '', fim: '', base: 'SERVICO' }], excluir: [] });
      await atualizarCache();
      toast({ tipo: 'sucesso', titulo: 'Preço salvo', descricao: `${nome}: ${fmtBRL(valor)} (os dois contratos)` });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    }
  };

  const th = 'whitespace-nowrap bg-[var(--vg-raised)] px-3 py-2.5 text-[12px] font-semibold text-[var(--vg-muted)] backdrop-blur first:rounded-l-xl last:rounded-r-xl';
  const campo = 'h-9 w-full rounded-lg border border-transparent bg-[var(--vg-inner)] px-2 text-[13px] outline-none transition focus:border-brand/40 focus:bg-card focus:ring-2 focus:ring-brand/15';

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <CardHeader
          title={<span className="inline-flex items-center gap-2"><FileText className="h-4 w-4 text-brand" /> Tabela do aditivo de preço (PDF)</span>}
          description="Solte o PDF do aditivo (CW18516 Interior, CW18518 Vale…). O portal lê o código SAP, o serviço e o valor, e o contrato e a vigência pelo texto do aditivo."
          action={
            <Button variant="secondary" size="sm" loading={lendo} onClick={() => input.current?.click()}>
              <Upload className="h-4 w-4" /> Escolher PDF
            </Button>
          }
        />
        <input ref={input} type="file" accept="application/pdf" multiple hidden onChange={(e) => abrir(e.target.files)} data-testid="pdf-aditivo" />
        {aditivos.length > 0 && (
          <div className="mt-4 space-y-3">
            {aditivos.map((a, i) => (
              <div key={a.arquivo + i} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3">
                <div className="min-w-[220px] flex-1">
                  <p className="text-[13.5px] font-semibold">{a.arquivo}</p>
                  <p className="text-[12.5px] text-muted">
                    {fmtInt(a.itens.length)} serviços · contrato {a.numero || '—'}{a.reajuste ? ` · reajuste ${a.reajuste}` : ''}
                    {a.naoLidas.length > 0 && <span className="text-danger"> · {a.naoLidas.length} linhas não lidas</span>}
                  </p>
                </div>
                <Select value={a.contrato ?? ''} onChange={(e) => setAditivos((x) => x.map((y, j) => (j === i ? { ...y, contrato: (e.target.value || null) as Contrato | null } : y)))} className="h-9 w-auto rounded-full text-[13px]">
                  <option value="">Os dois contratos</option>
                  <option value="INTERIOR">INTERIOR</option>
                  <option value="VALE">VALE</option>
                </Select>
                <label className="flex items-center gap-2 text-[12.5px] text-muted">
                  A partir de
                  <Input type="date" value={a.inicio} onChange={(e) => setAditivos((x) => x.map((y, j) => (j === i ? { ...y, inicio: e.target.value } : y)))} className="h-9 w-[160px]" />
                </label>
                <Button variant="ghost" size="icon" aria-label="Remover" onClick={() => setAditivos((x) => x.filter((_, j) => j !== i))}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            {aditivos.some((a) => a.avisos.length) && <Aviso tom="warning">{[...new Set(aditivos.flatMap((a) => a.avisos))].join(' · ')}</Aviso>}
            {aditivos.some((a) => a.naoLidas.length) && <Aviso tom="warning">Linhas não lidas: {aditivos.flatMap((a) => a.naoLidas).slice(0, 5).join(' · ')}</Aviso>}
            <div className="flex justify-end">
              <Button variant="brand" loading={gravando} disabled={!aditivos.some((a) => a.itens.length)} onClick={gravar}>
                Gravar {fmtInt(aditivos.reduce((s, a) => s + a.itens.length, 0))} preços
              </Button>
            </div>
          </div>
        )}
        {servicos.length > 0 && !aditivos.length && (
          <p className="mt-3 text-[12.5px] text-muted">
            {fmtInt(new Set(servicos.map((p) => chaveTipo(p.tipo))).size)} serviços com preço cadastrado · vigências a partir de {[...new Set(servicos.map((p) => p.inicio).filter(Boolean))].sort().map(fmtD).join(', ') || '—'}
          </p>
        )}
      </Card>

      {!comServicos && (
        <Aviso tom="info">
          A receita por serviço usa as abas <b>INTERIOR COM SERVIÇO</b> e <b>VALE COM SERVIÇO</b> da planilha. Importe a planilha de novo em Administração › Importar dados (com essas abas) para cada nota EXEC trazer os serviços executados.
        </Aviso>
      )}
      {semPreco.length > 0 && (
        <Aviso tom="warning">
          <b>{semPreco.length} serviços executados sem preço</b> ({fmtInt(semPreco.reduce((s, x) => s + x.semPreco, 0))} execuções fora da receita): {semPreco.slice(0, 6).map((x) => x.nome).join(', ')}{semPreco.length > 6 ? '…' : ''}. Digite o valor na tabela abaixo, se a Comgás paga por eles.
        </Aviso>
      )}

      <Card className="p-5">
        <CardHeader
          title="Preço e receita por serviço"
          description={`Receita das notas EXEC de ${fmtD(w.de)} a ${fmtD(w.ate)} = Σ quantidade × preço do serviço: ${fmtBRL(receita)}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Serviço ou código" className="h-9 w-[220px] rounded-full pl-9 text-[13px]" />
              </div>
              <Pills value={ver} onChange={setVer} itens={[{ value: 'exec', label: 'Executados', count: linhas.filter((x) => x.qtd > 0).length }, { value: 'sem', label: 'Sem preço', count: semPreco.length }, { value: 'todos', label: 'Todos', count: linhas.length }]} />
            </div>
          }
        />
        <div className="mt-4">
          {!vis.length ? (
            <EmptyState title={ver === 'sem' ? 'Todos os serviços executados têm preço' : 'Nada para mostrar'} description={!servicos.length ? 'Comece importando o PDF do aditivo.' : undefined} />
          ) : (
            <div className="max-h-[640px] overflow-auto rounded-2xl">
              <table className="w-full min-w-[900px] border-separate border-spacing-0 text-[13px]">
                <thead className="sticky top-0 z-[2]">
                  <tr>
                    <th className={`${th} text-left`}>Cód. SAP</th>
                    <th className={`${th} text-left`}>Serviço</th>
                    <th className={`${th} text-right`}>Executados</th>
                    <th className={`${th} text-right`}>Preço INTERIOR</th>
                    <th className={`${th} text-right`}>Preço VALE</th>
                    <th className={`${th} text-right`}>Receita no período</th>
                  </tr>
                </thead>
                <tbody>
                  {vis.map((x) => {
                    const sem = isNaN(x.interior) && isNaN(x.vale);
                    return (
                      <tr key={x.nome}>
                        <td className="tabular border-b border-[var(--vg-line)] px-3 py-1.5 text-muted">{x.cod || '—'}</td>
                        <td className="border-b border-[var(--vg-line)] px-3 py-1.5 font-semibold">
                          {x.nome}
                          {x.semPreco > 0 && <Badge tom="warning" className="ml-2 px-2 py-0 text-[10.5px]">sem preço</Badge>}
                        </td>
                        <td className="tabular border-b border-[var(--vg-line)] px-3 py-1.5 text-right">{x.qtd ? fmtInt(x.qtd) : <span className="text-muted">—</span>}</td>
                        {sem ? (
                          <td colSpan={2} className="border-b border-[var(--vg-line)] px-1 py-1">
                            <input className={`${campo} tabular text-right`} inputMode="decimal" placeholder="Digite o preço (os dois contratos)" aria-label={`Preço de ${x.nome}`} onBlur={(e) => { const v = lerNumeroBR(e.target.value); if (e.target.value.trim() && v >= 0) definir(x.nome, v); }} />
                          </td>
                        ) : (
                          <>
                            <td className="tabular border-b border-[var(--vg-line)] px-3 py-1.5 text-right">{isNaN(x.interior) ? '—' : num2(x.interior)}</td>
                            <td className="tabular border-b border-[var(--vg-line)] px-3 py-1.5 text-right">{isNaN(x.vale) ? '—' : num2(x.vale)}</td>
                          </>
                        )}
                        <td className="tabular border-b border-[var(--vg-line)] px-3 py-1.5 text-right font-semibold">{x.receita ? fmtBRL(x.receita) : <span className="text-muted">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
