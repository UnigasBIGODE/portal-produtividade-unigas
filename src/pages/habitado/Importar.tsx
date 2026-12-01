import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useHab } from '@/context/HabitadoContext';
import { api, mensagemErro } from '@/lib/api';
import { fmtDataHora, fmtInt } from '@/lib/utils';
import type { HabDados, Pendencia } from '@/lib/habitado/tipos';
import { ETAPAS_BM, ROTULO_STATUS, STATUS_OBRA } from '@/lib/habitado/tipos';
import { analisarBMs, analisarCronograma, aplicarControle, norm, type Aba, type AnaliseBMs, type AnaliseControle, type AnaliseCronograma } from '@/lib/habitado/importar';
import { hoje } from '@/lib/datas';
import { Aviso, Badge, Button, Card, PageHeader } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacao } from './comum';

type Tipo = 'cronograma' | 'controle' | 'bms' | 'desconhecido';
interface Arquivo {
  nome: string;
  tipo: Tipo;
  abas: Aba[];
}

async function lerArquivo(file: File): Promise<Arquivo> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
  const abas = wb.SheetNames.map((n) => ({ nome: n, linhas: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: '' }) }));
  const nomes = abas.map((a) => norm(a.nome));
  let tipo: Tipo = 'desconhecido';
  if (nomes.some((n) => /LNC\s*\d{4}/.test(n))) tipo = 'cronograma';
  else if (nomes.some((n) => /MEDICO|MEDICAO/.test(n))) tipo = 'bms';
  else if (abas.some((a) => a.linhas.slice(0, 5).some((r) => (r ?? []).some((v) => norm(v) === 'STATUS GERAL')))) tipo = 'controle';
  return { nome: file.name, tipo, abas };
}

const ROT: Record<Tipo, string> = { cronograma: 'Cronograma LNC', controle: 'Controle de Obras', bms: 'Planilha de BMs', desconhecido: 'Não reconhecido' };

export default function ImportarHab() {
  useTitulo('Importar Habitado');
  const { bruto, atualizar } = useHab();
  const toast = useToast();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [arquivos, setArquivos] = useState<Arquivo[]>([]);
  const [lendo, setLendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const dia = hoje();

  const adicionar = async (fs: FileList | null) => {
    if (!fs?.length) return;
    setLendo(true);
    setErro(null);
    try {
      const novos = await Promise.all([...fs].map(lerArquivo));
      setArquivos((a) => [...a.filter((x) => !novos.some((n) => n.tipo === x.tipo && n.tipo !== 'desconhecido')), ...novos]);
    } catch (e) {
      setErro('Não consegui ler o arquivo: ' + mensagemErro(e));
    } finally {
      setLendo(false);
      if (input.current) input.current.value = '';
    }
  };

  const analise = useMemo(() => {
    const cron = arquivos.find((a) => a.tipo === 'cronograma');
    const ctrl = arquivos.find((a) => a.tipo === 'controle');
    const bms = arquivos.find((a) => a.tipo === 'bms');
    let c: AnaliseCronograma | null = null;
    let k: AnaliseControle | null = null;
    let b: AnaliseBMs | null = null;
    if (cron) {
      c = analisarCronograma(cron.abas, dia);
      k = aplicarControle(ctrl?.abas ?? [], c.obras, c.dias, dia);
    }
    const obrasBase = c?.obras ?? bruto?.obras ?? [];
    if (bms) b = analisarBMs(bms.abas, obrasBase, dia);
    return { c, k, b, cron, ctrl, bms, obrasBase };
  }, [arquivos, bruto, dia]);

  const pendencias: Pendencia[] = [
    ...(analise.c?.pendencias ?? []).map((p) => ({ ...p, fonte: 'cronograma' as const })),
    ...(analise.k?.pendencias ?? []).map((p) => ({ ...p, fonte: 'controle' as const })),
    ...(analise.b?.pendencias ?? []).map((p) => ({ ...p, fonte: 'bms' as const })),
    ...(analise.b ? analise.b.bms.filter((x) => x.vinculo === 'pendente').map((x) => ({ tipo: 'CAMPO' as const, fonte: 'bms' as const, texto: `BM sem vínculo automático: ${x.enderecoOrigem} — vincular em "Vínculo de BMs".` })) : []),
  ];

  const gravar = async () => {
    const { c, k, b } = analise;
    if (!c && !b) return;
    if (b && !c && !bruto?.obras.length) {
      setErro('Carregue o cronograma antes (ou junto com) a planilha de BMs.');
      return;
    }
    setGravando(true);
    setErro(null);
    try {
      const partes = [...(c ? ['cronograma'] : []), ...(b ? ['bms'] : [])];
      const bmsEnvio = [...(k?.bms ?? []), ...(b?.bms ?? [])];
      const r = await api<HabDados>('habImportar', {
        partes,
        obras: c?.obras,
        dias: c?.dias,
        metas: c?.metas,
        etapas: k?.etapas,
        bms: c || b ? bmsEnvio : undefined,
        pendencias,
        arquivos: arquivos.filter((a) => a.tipo !== 'desconhecido').map((a) => a.nome).join(', '),
        resumo: c ? c.porAba.map((x) => `${x.ano}: ${x.obras} obras/${fmtInt(x.udas)} UDAs`).join(' · ') : '',
      });
      atualizar(() => r);
      toast({ tipo: 'sucesso', titulo: 'Habitado atualizado', descricao: `${r.obras.length} obras · ${r.bms.length} BMs` });
      setArquivos([]);
      navigate('/habitado');
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setGravando(false);
    }
  };

  const { c, k, b } = analise;
  const porStatus = c ? STATUS_OBRA.map((s) => ({ ...s, n: c.obras.filter((o) => o.status === s.v).length })) : [];

  return (
    <>
      <AvisoSimulacao />
      <PageHeader
        eyebrow="Habitado · Administração"
        title="Importar cronograma e BMs"
        subtitle="Solte os arquivos: o portal reconhece cada um pelas abas. Nada é gravado antes de você conferir o resumo."
        actions={
          (c || b) && (
            <Button variant="brand" loading={gravando} onClick={gravar}>
              <Upload className="h-4 w-4" /> Gravar no portal
            </Button>
          )
        }
      />
      {bruto?.importacao && (
        <p className="mb-4 text-[13px] text-muted">
          Última carga: {fmtDataHora(bruto.importacao.em)} por {bruto.importacao.por} · {bruto.importacao.arquivos} · {bruto.importacao.resumo}
        </p>
      )}
      <Card
        className="mb-6 cursor-pointer border-2 border-dashed p-8 text-center transition-colors hover:border-brand/40"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          adicionar(e.dataTransfer.files);
        }}
      >
        <FileSpreadsheet className="mx-auto mb-3 h-9 w-9 text-brand" />
        <p className="text-[15px] font-semibold">{lendo ? 'Lendo…' : 'Arraste ou clique para escolher os arquivos (.xlsx)'}</p>
        <p className="mt-1 text-[13px] text-muted">CRONOGRAMA LNC (obrigatório na 1ª carga) · Controle de Obras – Habitado (status e etapas) · BMS PENDENTES (medições)</p>
        <input ref={input} type="file" accept=".xlsx,.xls,.xlsm" multiple hidden onChange={(e) => adicionar(e.target.files)} data-testid="arquivos-hab" />
      </Card>
      {arquivos.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {arquivos.map((a) => (
            <Badge key={a.nome} tom={a.tipo === 'desconhecido' ? 'danger' : 'success'} className="py-1.5">
              {a.tipo === 'desconhecido' ? <X className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              {ROT[a.tipo]}: {a.nome}
              <button className="ml-1 opacity-60 hover:opacity-100" onClick={() => setArquivos((x) => x.filter((y) => y !== a))} aria-label="Remover">
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      {erro && <Aviso className="mb-6">{erro}</Aviso>}

      <div className="grid gap-6 lg:grid-cols-3">
        {c && (
          <Card className="p-5">
            <p className="label-xs mb-3">Cronograma</p>
            {c.porAba.map((x) => (
              <p key={x.aba} className="text-[14px]">
                <b>{x.aba}</b>: {x.obras} obras · {fmtInt(x.udas)} UDAs{x.semNc ? ` · ${x.semNc} sem NC` : ''}
              </p>
            ))}
            <p className="mt-2 text-[13px] text-muted">
              {c.obras.length} obras únicas (as que estão nas duas abas viram uma só) · {fmtInt(c.dias.length)} códigos diários · {c.metas.filter((m) => m.bp !== null).length} metas BP
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {porStatus.filter((s) => s.n).map((s) => (
                <Badge key={s.v}>{ROTULO_STATUS[s.v]}: {s.n}</Badge>
              ))}
            </div>
          </Card>
        )}
        {k && (
          <Card className="p-5">
            <p className="label-xs mb-3">Controle de Obras</p>
            {analise.ctrl ? (
              <>
                <p className="text-[14px]"><b>{k.casadas}</b> de {k.linhas} linhas vinculadas às obras do cronograma</p>
                <p className="mt-1 text-[13px] text-muted">Status e etapas dessas obras vêm do controle; as demais são deduzidas do cronograma. {k.bms.length} BMs (sem valores) criados pelas colunas de BM.</p>
              </>
            ) : (
              <p className="text-[13px] text-muted">Não enviado — status e etapas serão deduzidos do cronograma.</p>
            )}
          </Card>
        )}
        {b && (
          <Card className="p-5">
            <p className="label-xs mb-3">Planilha de BMs</p>
            <p className="text-[14px]"><b>{b.bms.length}</b> BMs · {b.semVinculo} sem vínculo automático</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {ETAPAS_BM.filter((e) => b.porStatus[e.k]).map((e) => (
                <Badge key={e.k}>{e.r}: {b.porStatus[e.k]}</Badge>
              ))}
            </div>
            <p className="mt-2 text-[13px] text-muted">{b.debitos.length} itens em "Pagar Débito" · {b.linhasAlteradas.length} em "Linhas Alteradas"</p>
          </Card>
        )}
      </div>

      {pendencias.length > 0 && (
        <Card className="mt-6 p-5">
          <p className="label-xs mb-3">O que não consegui importar ou interpretar ({pendencias.length})</p>
          <ul className="space-y-1.5 text-[13px]">
            {pendencias.map((p, i) => (
              <li key={i} className="flex gap-2">
                <Badge className="shrink-0">{p.tipo}</Badge>
                <span>
                  {p.texto}
                  {p.detalhe && <span className="block text-[12px] text-muted">{p.detalhe}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
