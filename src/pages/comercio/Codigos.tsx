import { useMemo, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useCom } from '@/context/ComercioContext';
import { mensagemErro } from '@/lib/api';
import { fmtInt } from '@/lib/utils';
import { ETAPAS_COMGAS, type CodigoCom } from '@/lib/comercio/tipos';
import { traduzir } from '@/lib/comercio/calculos';
import { ChartCard } from '@/components/ChartCard';
import { Aviso, Badge, Button, Card, ErrorState, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { AvisoSimulacaoCom } from './comum';

export default function CodigosCom() {
  useTitulo('Códigos da Comgás · Comércio');
  const { dados, salvarCodigos, erro, recarregar } = useCom();
  const toast = useToast();
  const [rasc, setRasc] = useState<CodigoCom[] | null>(null);
  const [salvando, setSalvando] = useState(false);
  const lista = useMemo(() => rasc ?? dados?.codigos ?? [], [rasc, dados]);
  const { uso, soltas } = useMemo(() => {
    const t = new Map(lista.map((c) => [c.cod, c]));
    const u = new Map<string, number>(), s = new Map<string, { cod: string; n: number }>();
    (dados?.obras ?? []).forEach((o) => {
      const x = traduzir(o.sitCod, t);
      if (x) u.set(x.cod, (u.get(x.cod) ?? 0) + 1);
      else s.set(o.sit || '(vazia)', { cod: o.sitCod, n: (s.get(o.sit || '(vazia)')?.n ?? 0) + 1 });
    });
    return { uso: u, soltas: [...s] };
  }, [lista, dados]);
  const mudar = (i: number, p: Partial<CodigoCom>) => setRasc(lista.map((c, j) => (j === i ? { ...c, ...p, origem: 'manual' } : c)));
  const salvar = async () => {
    setSalvando(true);
    try {
      await salvarCodigos(lista);
      setRasc(null);
      toast({ tipo: 'sucesso', titulo: 'Tabela salva', descricao: 'As etapas de todas as obras já foram recalculadas.' });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  };
  return (
    <>
      <AvisoSimulacaoCom />
      <PageHeader
        eyebrow="Comércio · Administração"
        title="Códigos da Comgás"
        subtitle="Diz em que etapa do portal a obra está, conforme o código da situação. O código mais completo vale mais: 03.01.01 vence 03."
        actions={<><Button variant="secondary" onClick={() => setRasc([{ cod: '', descricao: '', etapa: 'ORCAMENTO', s: 'ANDAMENTO', origem: 'manual' }, ...lista])}><Plus className="h-4 w-4" /> Novo código</Button><Button variant="brand" disabled={!rasc} loading={salvando} onClick={salvar}><Save className="h-4 w-4" /> Salvar</Button></>}
      />
      {!dados ? (erro ? <Card><ErrorState mensagem={mensagemErro(erro)} onRetry={recarregar} /></Card> : <Skeleton className="h-72" />) : (
        <>
          {!!soltas.length && (
            <Aviso tom="warning" className="mb-6">
              <b>Códigos sem etapa definida:</b>
              <ul className="mt-1 space-y-1">{soltas.map(([s, x]) => <li key={s} className="flex flex-wrap items-center gap-2">{s} ({x.n}) {x.cod && <Button size="sm" variant="secondary" onClick={() => setRasc([{ cod: x.cod, descricao: s.replace(/^[\d.\s–-]+/, ''), etapa: 'ORCAMENTO', s: 'ANDAMENTO', origem: 'manual' }, ...lista])}>Definir etapa</Button>}</li>)}</ul>
            </Aviso>
          )}
          <ChartCard title="Tradução" description="As linhas marcadas como “sugestão” foram deduzidas do texto da situação. Confira com quem usa o GetDoc.">
            <div className="space-y-2">
              {lista.map((c, i) => (
                <div key={i} className="grid items-center gap-2 border-b border-line pb-2 md:grid-cols-[110px_minmax(0,1.3fr)_minmax(0,1fr)_170px_150px_44px]">
                  <Input value={c.cod} aria-label="Código" placeholder="02" onChange={(e) => mudar(i, { cod: e.target.value.trim() })} />
                  <Input value={c.descricao} aria-label="Descrição" onChange={(e) => mudar(i, { descricao: e.target.value })} />
                  <Select value={c.etapa} onChange={(e) => mudar(i, { etapa: e.target.value as CodigoCom['etapa'] })}>
                    {ETAPAS_COMGAS.map((e) => <option key={e.k} value={e.k}>{e.r}</option>)}
                    <option value="FORA">Em tratativa (fora do fluxo)</option>
                  </Select>
                  {c.etapa === 'FORA' ? <span /> : <Select value={c.s} onChange={(e) => mudar(i, { s: e.target.value as CodigoCom['s'] })}><option value="ANDAMENTO">Ainda não concluiu</option><option value="CONCLUIDO">Já concluiu</option></Select>}
                  <span className="flex items-center gap-2 text-[12.5px] text-muted">{fmtInt(uso.get(c.cod) ?? 0)} obras {c.origem === 'sugestao' && <Badge tom="warning">sugestão</Badge>}</span>
                  <Button variant="ghost" size="icon" aria-label={`Excluir ${c.cod}`} onClick={() => setRasc(lista.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
          </ChartCard>
        </>
      )}
    </>
  );
}
