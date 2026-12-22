import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ClipboardPaste, FileSpreadsheet, History, Trash2, Upload, Wallet } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useGasistas, useTitulo } from '@/hooks/queries';
import { analisarTabela, lerArquivo, lerTexto, ROTULO_CAMPO, type Analise, type Padroes } from '@/lib/importacao';
import { ciclo, fmtD, hoje } from '@/lib/datas';
import { fmtBRL, fmtDataHora, fmtInt } from '@/lib/utils';
import type { Contrato, Importacao } from '@/lib/types';
import { Aviso, Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Skeleton, Textarea } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { TabelaDados } from '@/components/TabelaDados';

const LOTE = 2500;

export default function Importar() {
  useTitulo('Importar dados');
  const { config, atualizarSessao } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const dia = config?.cicloDia ?? 16;
  const cy = ciclo(hoje(), dia);
  const gasistas = useGasistas();
  const [padroesBase, setPadroes] = useState<Padroes>({ contrato: 'AUTO', data: hoje(), vigencia: cy });
  const padroes = useMemo<Padroes>(
    () => ({ ...padroesBase, contratoGasista: new Map((gasistas.data ?? []).filter((g) => g.contrato === 'INTERIOR' || g.contrato === 'VALE').map((g) => [g.nome, g.contrato as Contrato])) }),
    [padroesBase, gasistas.data],
  );
  const [fontes, setFontes] = useState<{ nome: string; linhas: unknown[][] }[]>([]);
  const [colado, setColado] = useState('');
  const [modo, setModo] = useState<'mesclar' | 'substituirPeriodo'>('mesclar');
  const [progresso, setProgresso] = useState<{ feito: number; total: number; rotulo: string } | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const hist = useQuery({ queryKey: ['importacoes'], queryFn: () => api<Importacao[]>('importacoes') });

  const analises: Analise[] = useMemo(() => [...fontes, ...(colado.trim() ? [{ nome: 'Texto colado', linhas: lerTexto(colado) }] : [])].map((f) => analisarTabela(f.nome, f.linhas, padroes)), [fontes, colado, padroes]);
  const validas = analises.filter((a) => a.tipo && !a.erro && (a.notas.length || a.custos.length || a.precos.length || a.servicos.length));
  const totalServicos = validas.reduce((s, a) => s + a.servicos.length, 0);
  const totalNotas = new Set(validas.flatMap((a) => a.notas.map((n, i) => n[0] || `${a.nome}#${i}`))).size;
  const totalCustos = validas.reduce((s, a) => s + a.custos.length, 0);
  const totalPrecos = validas.reduce((s, a) => s + a.precos.length, 0);

  async function abrir(files: FileList | File[]) {
    const lidas: { nome: string; linhas: unknown[][] }[] = [];
    for (const f of Array.from(files)) {
      try {
        lidas.push(...(await lerArquivo(f)));
      } catch (e) {
        toast({ tipo: 'erro', titulo: `Não foi possível ler ${f.name}`, descricao: mensagemErro(e) });
      }
    }
    setFontes((x) => [...x, ...lidas]);
    setResultado(null);
  }

  async function importar() {
    setResultado(null);
    const lote = Math.random().toString(36).slice(2, 10);
    let novas = 0, atualizadas = 0, ignoradas = 0, removidas = 0;
    try {
      // serviços executados (abas "COM SERVIÇO") viram a 10ª coluna de cada nota: "descrição×qtd|…"
      const porNota = new Map<string, string[]>();
      validas.flatMap((a) => a.servicos).forEach(([n, sv, q]) => porNota.set(n, [...(porNota.get(n) ?? []), `${sv}×${q}`]));
      // a mesma nota pode vir em mais de uma aba (ex.: GERAL e INTERIOR): fica uma só, a da última aba
      const unicas = [...new Map(validas.flatMap((a) => a.notas).map((n) => [n[0] || Math.random().toString(), n] as const)).values()];
      const notas = unicas.map((n) => (totalServicos ? ([n[0], n[1], n[2], n[3], n[4], n[5], n[6], n[7], n[8], (porNota.get(n[0]) ?? []).join("|")] as typeof n) : n));
      const datasContratos = modo === 'substituirPeriodo' ? [...new Set(notas.map((n) => `${n[1]}|${n[8]}`))] : [];
      for (let i = 0; i < notas.length; i += LOTE) {
        setProgresso({ feito: i, total: notas.length, rotulo: 'Enviando notas' });
        const r = await api<{ novas: number; atualizadas: number; ignoradas: number; removidas: number }>('importarNotas', { lote, modo, primeiro: i === 0, datasContratos: i === 0 ? datasContratos : [], linhas: notas.slice(i, i + LOTE) });
        novas += r.novas;
        atualizadas += r.atualizadas;
        ignoradas += r.ignoradas;
        removidas += r.removidas;
      }
      let cn = 0, ca = 0;
      const custos = validas.flatMap((a) => a.custos);
      if (custos.length) {
        setProgresso({ feito: 0, total: custos.length, rotulo: 'Enviando custos' });
        const r = await api<{ novas: number; atualizadas: number; ignoradas: number }>('importarCustos', { linhas: custos });
        cn = r.novas;
        ca = r.atualizadas;
        ignoradas += r.ignoradas;
      }
      let pn = 0, pa = 0;
      const precos = validas.flatMap((a) => a.precos);
      if (precos.length) {
        setProgresso({ feito: 0, total: precos.length, rotulo: 'Enviando preços' });
        const r = await api<{ novas: number; atualizadas: number; ignoradas: number }>('importarPrecos', { linhas: precos });
        pn = r.novas;
        pa = r.atualizadas;
        ignoradas += r.ignoradas;
      }
      const datas = validas.flatMap((a) => [a.de, a.ate]).filter(Boolean).sort();
      await api('registrarImportacao', {
        tipo: [notas.length && 'notas', custos.length && 'custos', precos.length && 'preços'].filter(Boolean).join(' + '),
        arquivo: validas.map((a) => a.nome).join(', ').slice(0, 300),
        linhas: notas.length + custos.length + precos.length,
        novas: novas + cn + pn,
        atualizadas: atualizadas + ca + pa,
        ignoradas,
        de: datas[0],
        ate: datas[datas.length - 1],
      });
      setResultado(
        [notas.length && `${fmtInt(novas)} notas novas, ${fmtInt(atualizadas)} atualizadas${removidas ? `, ${fmtInt(removidas)} removidas antes` : ''}`, custos.length && `${fmtInt(cn)} custos novos, ${fmtInt(ca)} atualizados`, precos.length && `${fmtInt(pn)} preços novos, ${fmtInt(pa)} atualizados`, ignoradas && `${fmtInt(ignoradas)} linhas ignoradas`].filter(Boolean).join(' · '),
      );
      setFontes([]);
      setColado('');
      await atualizarSessao();
      await qc.invalidateQueries();
      toast({ tipo: 'sucesso', titulo: 'Importação concluída' });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'A importação parou', descricao: `${mensagemErro(e)} O que já foi enviado ficou salvo; envie de novo para completar (as notas repetidas são atualizadas, não duplicadas).` });
    } finally {
      setProgresso(null);
    }
  }

  return (
    <>
      <PageHeader eyebrow="Administração" title="Importar dados" subtitle="Base de notas (linha a linha) e tabela de custos por gasista. Excel, CSV ou colado do Excel." />

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div
            onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastando(false); void abrir(e.dataTransfer.files); }}
            className={`grid place-items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${arrastando ? 'border-brand bg-brand/[0.05]' : 'border-line'}`}
          >
            <FileSpreadsheet className="h-8 w-8 text-brand" />
            <p className="mt-3 text-[15px] font-semibold">Arraste as planilhas aqui</p>
            <p className="mt-1 text-[13px] text-muted">.xlsx (todas as abas), .csv ou .txt · o tipo de cada aba é reconhecido pelos cabeçalhos</p>
            <Button className="mt-4" variant="brand" onClick={() => entrada.current?.click()}>
              <Upload className="h-4 w-4" /> Escolher arquivos
            </Button>
            <input ref={entrada} type="file" multiple accept=".xlsx,.xlsm,.xls,.ods,.csv,.tsv,.txt" className="hidden" onChange={(e) => { if (e.target.files) void abrir(e.target.files); e.target.value = ''; }} />
          </div>
          <Field className="mt-4" label={<span className="inline-flex items-center gap-1.5"><ClipboardPaste className="h-3.5 w-3.5" /> Ou cole direto do Excel</span>}>
            <Textarea rows={4} value={colado} onChange={(e) => setColado(e.target.value)} placeholder={'Nota\tData\tStatus usuário\tTIPO DE SERVIÇO\tCIDADE\tGASISTA\tSEGUIMENTO\tContexto\tCONTRATO'} className="font-mono text-[12px]" />
          </Field>
        </Card>

        <Card className="p-5">
          <CardHeader title="Valores padrão" description="Usados só quando a planilha não tem a coluna correspondente." />
          <div className="mt-4 space-y-3">
            <Field label="Contrato (sem coluna CONTRATO)" hint={padroes.contrato === 'AUTO' ? 'Usa o contrato cadastrado do gasista; sem cadastro, a cidade (Vale do Paraíba = VALE); senão INTERIOR.' : undefined}>
              <Select value={padroes.contrato} onChange={(e) => setPadroes({ ...padroesBase, contrato: e.target.value as Padroes['contrato'] })}>
                <option value="AUTO">Automático (gasista e cidade)</option>
                <option value="INTERIOR">INTERIOR</option>
                <option value="VALE">VALE</option>
              </Select>
            </Field>
            <Field label="Data das notas (sem coluna de data)">
              <Input type="date" value={padroes.data} onChange={(e) => setPadroes({ ...padroesBase, data: e.target.value || hoje() })} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Vigência dos custos: de">
                <Input type="date" value={padroes.vigencia.de} onChange={(e) => setPadroes({ ...padroesBase, vigencia: { ...padroes.vigencia, de: e.target.value } })} />
              </Field>
              <Field label="até">
                <Input type="date" value={padroes.vigencia.ate} onChange={(e) => setPadroes({ ...padroesBase, vigencia: { ...padroes.vigencia, ate: e.target.value } })} />
              </Field>
            </div>
            <Field label="Notas já existentes" hint={modo === 'mesclar' ? 'Nota com o mesmo número é atualizada (vale o status mais recente).' : 'Apaga as notas das mesmas datas e contratos do arquivo e grava as novas. Use quando a planilha não tem número de nota.'}>
              <Select value={modo} onChange={(e) => setModo(e.target.value as typeof modo)}>
                <option value="mesclar">Mesclar pelo número da nota</option>
                <option value="substituirPeriodo">Substituir as datas do arquivo</option>
              </Select>
            </Field>
          </div>
        </Card>
      </section>

      <AnimatePresence>
        {analises.length > 0 && (
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 space-y-3">
            {analises.map((a, i) => (
              <Card key={a.nome + i} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tom={a.erro ? 'danger' : a.tipo === 'notas' ? 'neutral' : a.tipo === 'precos' || a.tipo === 'servicos' ? 'success' : 'warning'}>{a.erro ? 'Não reconhecida' : a.tipo === 'notas' ? 'Base de notas' : a.tipo === 'precos' ? 'Preços Comgás' : a.tipo === 'servicos' ? 'Serviços executados' : 'Custos por gasista'}</Badge>
                  <p className="min-w-0 flex-1 truncate text-[14px] font-semibold">{a.nome}</p>
                  {a.nome !== 'Texto colado' && (
                    <Button size="sm" variant="ghost" onClick={() => setFontes((x) => x.filter((f) => f.nome !== a.nome))} aria-label={`Remover ${a.nome}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                {a.erro ? (
                  <p className="mt-2 text-[13px] text-danger">{a.erro}</p>
                ) : (
                  <>
                    <p className="mt-2 text-[13px] text-muted">
                      {a.tipo === 'notas' ? (
                        <>
                          <b className="text-fg">{fmtInt(a.notas.length)}</b> notas · EXEC {fmtInt(a.notas.filter((n) => n[2] === 'EXEC').length)} · NEXEC {fmtInt(a.notas.filter((n) => n[2] === 'NEXEC').length)} · {fmtInt(new Set(a.notas.map((n) => n[5])).size)} gasistas · de <b className="text-fg">{fmtD(a.de)}</b> a <b className="text-fg">{fmtD(a.ate)}</b>
                          {a.servicos.length > 0 && <> · <b className="text-fg">{fmtInt(a.servicos.length)}</b> serviços executados</>}
                          {a.emAndamento > 0 && <> · {fmtInt(a.emAndamento)} em andamento (EPRO), ficam de fora</>}
                          {a.materiais > 0 && <> · {fmtInt(a.materiais)} linhas de material</>}
                        </>
                      ) : a.tipo === 'servicos' ? (
                        <>
                          <b className="text-fg">{fmtInt(a.servicos.length)}</b> serviços executados em {fmtInt(new Set(a.servicos.map((x) => x[0])).size)} notas · {fmtInt(new Set(a.servicos.map((x) => x[1])).size)} códigos diferentes — a receita é calculada por serviço com a tabela de preços do aditivo
                        </>
                      ) : a.tipo === 'precos' ? (
                        <>
                          <b className="text-fg">{fmtInt(a.precos.length)}</b> preços por tipo de serviço · de {fmtBRL(Math.min(...a.precos.map((p) => p.valor)))} a {fmtBRL(Math.max(...a.precos.map((p) => p.valor)))}
                        </>
                      ) : (
                        <>
                          <b className="text-fg">{fmtInt(a.custos.length)}</b> lançamentos · total {fmtBRL(a.custos.reduce((s, c) => s + c.salario + c.combustivel + c.pedagio + c.outras, 0))} · vigências de {fmtD(a.de)} a {fmtD(a.ate)}
                        </>
                      )}
                      {a.ignoradas > 0 && <> · {fmtInt(a.ignoradas)} linhas ignoradas</>}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {Object.entries(a.mapa).map(([k, i2]) => (
                        <span key={k} className="rounded-full border border-line bg-elevated/60 px-2 py-0.5 text-[11px]">
                          {ROTULO_CAMPO[k]} ← <b className="text-brand">{String(a.cabecalho[i2])}</b>
                        </span>
                      ))}
                    </div>
                    {(a.porCadastro > 0 || a.porCidade > 0) && (
                      <Aviso tom="info" className="mt-2 text-[12.5px]">
                        Sem coluna CONTRATO: {a.porCadastro > 0 && <>{fmtInt(a.porCadastro)} linhas pelo <b>cadastro do gasista</b></>}
                        {a.porCadastro > 0 && a.porCidade > 0 && ' · '}
                        {a.porCidade > 0 && <>{fmtInt(a.porCidade)} como <b>VALE pela cidade</b></>}. Confira em Administração › Gasistas e contratos.
                      </Aviso>
                    )}
                    {(a.semContrato > 0 || a.semData > 0 || a.semVigencia > 0) && (
                      <Aviso tom="warning" className="mt-2 text-[12.5px]">
                        {a.semContrato > 0 && <>Sem coluna CONTRATO: {fmtInt(a.semContrato)} linhas vão para <b>{padroes.contrato === 'AUTO' ? 'INTERIOR' : padroes.contrato}</b>{padroes.contrato === 'AUTO' && ' (gasista sem cadastro e cidade fora do Vale)'}. </>}
                        {a.semData > 0 && <>{fmtInt(a.semData)} notas sem data legível ficam em <b>{fmtD(padroes.data)}</b>. </>}
                        {a.semVigencia > 0 && <>{fmtInt(a.semVigencia)} custos sem Início/Fim usam a vigência <b>{fmtD(padroes.vigencia.de)} a {fmtD(padroes.vigencia.ate)}</b>.</>}
                      </Aviso>
                    )}
                  </>
                )}
              </Card>
            ))}
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="brand" size="lg" disabled={!validas.length || !!progresso} loading={!!progresso} onClick={importar}>
                <Upload className="h-4 w-4" /> Importar {[totalNotas && `${fmtInt(totalNotas)} notas`, totalCustos && `${fmtInt(totalCustos)} custos`, totalPrecos && `${fmtInt(totalPrecos)} preços`].filter(Boolean).join(' e ')}
              </Button>
              {progresso && (
                <div className="min-w-[240px] flex-1">
                  <p className="text-[12px] text-muted">{progresso.rotulo}… {fmtInt(progresso.feito)} de {fmtInt(progresso.total)}</p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-elevated">
                    <motion.div className="h-full rounded-full bg-brand" animate={{ width: `${(progresso.feito / Math.max(1, progresso.total)) * 100}%` }} />
                  </div>
                </div>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      {resultado && (
        <Aviso tom="success" className="mt-4 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {resultado}
        </Aviso>
      )}

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title="Formato 1 · Base de notas" description="Uma linha por nota. Nomes parecidos de coluna também são reconhecidos." />
          <p className="mt-3 font-mono text-[12px] text-muted">Nota · Data (conclusão/execução) · Status usuário (EXEC/NEXEC) · TIPO DE SERVIÇO · CIDADE · GASISTA · SEGUIMENTO · Contexto/Motivo NEXEC · CONTRATO</p>
        </Card>
        <Card className="p-5">
          <CardHeader title={<span className="inline-flex items-center gap-2"><Wallet className="h-4 w-4" /> Formato 2 · Custos por gasista</span>} description="Uma linha por gasista e vigência (ex.: um ciclo)." />
          <p className="mt-3 font-mono text-[12px] text-muted">GASISTA · CONTRATO · Início · Fim · Salário/Encargos · Combustível · Pedágio · Outras Despesas · Meta CI</p>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <CardHeader title="Formato 3 · Preços Comgás" description="Valor pago por tipo de serviço. Contrato e vigência são opcionais (vazio = vale para os dois contratos e sempre)." />
          <p className="mt-3 font-mono text-[12px] text-muted">TIPO DE SERVIÇO · VALOR · [CONTRATO] · [Início] · [Fim]</p>
        </Card>
      </section>

      <Card className="mt-6 p-5">
        <CardHeader title={<span className="inline-flex items-center gap-2"><History className="h-4 w-4" /> Histórico de importações</span>} description="As 500 mais recentes" />
        <div className="mt-4">
          {hist.isLoading ? (
            <Skeleton className="h-32" />
          ) : !hist.data?.length ? (
            <EmptyState title="Nenhuma importação ainda" />
          ) : (
            <TabelaDados
              linhas={hist.data}
              chave={(h) => h.id}
              ordemInicial={{ k: 'data', d: -1 }}
              alturaMax={420}
              colunas={[
                { k: 'data', rotulo: 'Quando', celula: (h) => fmtDataHora(h.data) },
                { k: 'usuario', rotulo: 'Por', esconder: 'md' },
                { k: 'tipo', rotulo: 'Tipo' },
                { k: 'arquivo', rotulo: 'Arquivo', className: 'max-w-[320px] truncate', esconder: 'lg' },
                { k: 'periodo', rotulo: 'Período', semOrdem: true, celula: (h) => (h.de ? `${fmtD(h.de)} a ${fmtD(h.ate)}` : '—'), esconder: 'md' },
                { k: 'novas', rotulo: 'Novas', tipo: 'int' },
                { k: 'atualizadas', rotulo: 'Atualizadas', tipo: 'int' },
                { k: 'ignoradas', rotulo: 'Ignoradas', tipo: 'int', esconder: 'lg' },
              ]}
            />
          )}
        </div>
      </Card>
      <ExcluirPeriodo />
    </>
  );
}

function ExcluirPeriodo() {
  const qc = useQueryClient();
  const toast = useToast();
  const { atualizarSessao } = useAuth();
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [c, setC] = useState<'all' | Contrato>('all');
  const [indo, setIndo] = useState(false);
  return (
    <Card className="mt-6 p-5">
      <CardHeader title="Excluir notas de um período" description="Para refazer uma importação errada. Os custos não são afetados." />
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <Field label="De"><Input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></Field>
        <Field label="Até"><Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></Field>
        <Field label="Contrato">
          <Select value={c} onChange={(e) => setC(e.target.value as typeof c)}>
            <option value="all">INTERIOR e VALE</option>
            <option value="INTERIOR">INTERIOR</option>
            <option value="VALE">VALE</option>
          </Select>
        </Field>
        <Button
          variant="danger"
          disabled={!de || !ate}
          loading={indo}
          onClick={async () => {
            if (!confirm(`Excluir as notas de ${fmtD(de)} a ${fmtD(ate)} (${c === 'all' ? 'INTERIOR e VALE' : c})? Não dá para desfazer.`)) return;
            setIndo(true);
            try {
              const r = await api<{ removidas: number }>('excluirNotasPeriodo', { de, ate, contratos: c === 'all' ? [] : [c] });
              await atualizarSessao();
              await qc.invalidateQueries();
              toast({ tipo: 'sucesso', titulo: `${fmtInt(r.removidas)} notas excluídas` });
            } catch (e) {
              toast({ tipo: 'erro', titulo: 'Não foi possível excluir', descricao: mensagemErro(e) });
            } finally {
              setIndo(false);
            }
          }}
        >
          <Trash2 className="h-4 w-4" /> Excluir notas
        </Button>
      </div>
    </Card>
  );
}
