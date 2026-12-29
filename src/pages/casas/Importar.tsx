import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { api, mensagemErro } from '@/lib/api';
import { hoje } from '@/lib/datas';
import { fmtDataHora, fmtInt } from '@/lib/utils';
import { lerArquivosCasas, notasParaGravar, ROTULO_ABA_CAS, type LeituraCas } from '@/lib/casas/importar';
import type { CasDados } from '@/lib/casas/tipos';
import { Aviso, Badge, Button, Card, Field, Input, PageHeader } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { useCas } from './useCas';

export default function ImportarCas() {
  useTitulo('Importar planilhas · Casas/Ramal');
  const cas = useCas();
  const toast = useToast();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [lido, setLido] = useState<LeituraCas | null>(null);
  const [desde, setDesde] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<'lendo' | 'gravando' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const de = desde ?? cas.dados?.desde ?? '2026-09-01';

  const ler = async (fs: File[], d = de) => {
    if (!fs.length) return;
    setFiles(fs);
    setOcupado('lendo');
    setErro(null);
    setLido(null);
    // deixa a tela mostrar "Lendo…" antes do trabalho pesado
    await new Promise((r) => setTimeout(r, 50));
    try { setLido(await lerArquivosCasas(fs, d, hoje())); } catch (e) { setErro(mensagemErro(e)); } finally { setOcupado(null); if (input.current) input.current.value = ''; }
  };
  const r = useMemo(() => {
    if (!lido) return null;
    const antes = new Set((cas.dados?.notas ?? []).map((n) => n.nota));
    const notas = notasParaGravar(lido, antes);
    return { notas, novas: notas.filter((n) => !antes.has(n.nota)).length, itens: lido.lotes.reduce((s, l) => s + l.itens.length, 0) };
  }, [lido, cas.dados]);
  const vazio = !!r && !r.notas.length && !r.itens && !lido!.lecoms.length;

  const gravar = async () => {
    if (!lido || !r) return;
    setOcupado('gravando');
    setErro(null);
    try {
      cas.definir(await api<CasDados>('casImportar', { notas: r.notas, lotes: lido.lotes, lecoms: lido.lecoms, pendencias: lido.pendencias, fontes: lido.fontes, desde: de, arquivos: [...new Set(lido.abas.map((a) => a.arquivo))] }));
      toast({ tipo: 'sucesso', titulo: 'Planilhas importadas', descricao: `${r.novas} notas novas · ${r.notas.length - r.novas} atualizadas` });
      navigate('/casas');
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setOcupado(null);
    }
  };

  return (
    <>
      <PageHeader eyebrow="Casas/Ramal" title="Importar planilhas" subtitle="Pode soltar tudo de uma vez: o portal reconhece cada arquivo e cruza pela nota. Nada é gravado antes de você conferir." actions={r && <Button variant="brand" loading={ocupado === 'gravando'} disabled={vazio} onClick={gravar}><Upload className="h-4 w-4" /> Gravar no portal</Button>} />
      <Card className="mb-6 cursor-pointer border-2 border-dashed p-8 text-center transition-colors hover:border-brand/40" onClick={() => !cas.carregando && !ocupado && input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!cas.carregando && !ocupado) ler([...e.dataTransfer.files]); }}>
        <FileSpreadsheet className="mx-auto mb-3 h-9 w-9 text-brand" />
        <p className="text-[16px] font-semibold">{ocupado === 'lendo' ? 'Lendo os arquivos…' : files.length ? `${files.length} arquivo(s) escolhido(s)` : 'Arraste ou clique para escolher os arquivos (.xlsx ou .csv)'}</p>
        <p className="mt-1 text-[13px] text-muted">Programação, planilhas de medição, extração do SAP, GESC e controle de Lecom</p>
        <input ref={input} type="file" multiple accept=".xlsx,.xls,.xlsm,.csv" hidden data-testid="arquivos-casas" onChange={(e) => ler([...(e.target.files ?? [])])} />
      </Card>
      <Card className="mb-6 p-5">
        <div className="max-w-xs"><Field label="Serviços executados a partir de" hint="A programação tem serviços antigos, já medidos. Antes desta data eles ficam de fora."><Input type="date" value={de} onChange={(e) => { if (!e.target.value) return; setDesde(e.target.value); if (files.length) ler(files, e.target.value); }} /></Field></div>
      </Card>
      {erro && <Aviso className="mb-6">{erro}</Aviso>}
      {lido && r && (
        <div className="space-y-6">
          {lido.erros.map((e) => <Aviso key={e.arquivo} tom="warning"><b>{e.arquivo}:</b> {e.erro}</Aviso>)}
          {lido.abas.some((a) => a.tipo === 'MEDICAO') && !lido.abas.some((a) => a.tipo === 'GESC' && /\.csv$/i.test(a.arquivo)) && <Aviso tom="info">Sem a extração do GESC, os IDs que só estão lá não entram.</Aviso>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[[r.novas, 'notas novas'], [r.notas.length - r.novas, 'notas atualizadas'], [r.itens, 'linhas de medição'], [lido.lecoms.length, 'Lecoms']].map(([n, t]) => <Card key={t} className="p-5"><p className="text-[28px] font-bold tabular">{fmtInt(n as number)}</p><p className="text-[14px] font-semibold">{t}</p></Card>)}
          </div>
          <Card className="p-5">
            <p className="text-[15px] font-semibold">O que foi reconhecido</p>
            <ul className="mt-3 max-h-96 divide-y divide-line overflow-auto text-[13.5px]">
              {lido.abas.map((a, i) => <li key={i} className={`flex flex-wrap items-center gap-2 py-2 ${a.ignorada ? 'text-muted' : ''}`}><Badge tom={a.ignorada ? 'neutral' : 'info'}>{ROTULO_ABA_CAS[a.tipo]}</Badge><b>{a.arquivo}</b><span className="text-muted">› {a.aba.trim()}</span><span>{a.ignorada ? `Não usada. ${a.ignorada}` : a.resumo}</span></li>)}
            </ul>
          </Card>
          {!!lido.pendencias.length && <Card className="p-5"><p className="text-[15px] font-semibold">A confirmar ({lido.pendencias.length})</p><ul className="mt-3 max-h-72 divide-y divide-line overflow-auto text-[13.5px]">{lido.pendencias.map((p) => <li key={p.texto} className="py-2">{p.texto}{p.detalhe && <span className="block text-muted">{p.detalhe}</span>}</li>)}</ul></Card>}
        </div>
      )}
      {!lido && !!cas.dados?.importacoes.length && <Card className="p-5"><p className="text-[15px] font-semibold">Últimas importações</p><ul className="mt-2 divide-y divide-line text-[13.5px]">{cas.dados.importacoes.map((i) => <li key={i.em} className="py-2"><b>{fmtDataHora(i.em)}</b> por {i.por}<span className="block break-words text-muted">{i.arquivos}</span></li>)}</ul></Card>}
    </>
  );
}
