import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useTitulo } from '@/hooks/queries';
import type { ConfigPublica } from '@/lib/types';
import { Button, Card, CardHeader, Field, Input, PageHeader } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { fmtD } from '@/lib/datas';

export default function Configuracoes() {
  useTitulo('Configurações');
  const { config, setConfig } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV] = useState({ nome_portal: '', ciclo_dia: '16', uf_padrao: 'SP', email_suporte: '', meta_nexec_pct: '15' });
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (config) setV({ nome_portal: config.nomePortal, ciclo_dia: String(config.cicloDia), uf_padrao: config.ufPadrao, email_suporte: config.emailSuporte, meta_nexec_pct: String(config.metaNexecPct) });
  }, [config]);
  const salvar = async () => {
    setSalvando(true);
    try {
      const c = await api<ConfigPublica>('salvarConfig', v);
      setConfig(c);
      await qc.invalidateQueries();
      toast({ tipo: 'sucesso', titulo: 'Configurações salvas' });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  };
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Administração" title="Configurações" actions={<Button variant="brand" loading={salvando} onClick={salvar}><Save className="h-4 w-4" /> Salvar</Button>} />
      <div className="space-y-4">
        <Card className="p-5">
          <CardHeader title="Ciclo e metas" />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Dia de início do ciclo" hint="Ex.: 16 = ciclos de 16 a 15. Usado nos atalhos e no agrupamento por ciclo.">
              <Input type="number" min={1} max={28} value={v.ciclo_dia} onChange={(e) => setV({ ...v, ciclo_dia: e.target.value })} />
            </Field>
            <Field label="Limite de NEXEC aceitável (%)" hint="Marca no cartão NEXEC e cores do mapa.">
              <Input type="number" min={1} max={100} value={v.meta_nexec_pct} onChange={(e) => setV({ ...v, meta_nexec_pct: e.target.value })} />
            </Field>
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title="Portal" />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Nome do portal"><Input value={v.nome_portal} onChange={(e) => setV({ ...v, nome_portal: e.target.value })} /></Field>
            <Field label="UF padrão dos municípios" hint="Para localizar as cidades no mapa."><Input maxLength={2} value={v.uf_padrao} onChange={(e) => setV({ ...v, uf_padrao: e.target.value.toUpperCase() })} /></Field>
            <Field label="E-mail de suporte" className="sm:col-span-2"><Input type="email" value={v.email_suporte} onChange={(e) => setV({ ...v, email_suporte: e.target.value })} /></Field>
          </div>
        </Card>
        <Card className="p-5 text-[13px] text-muted">
          Dados na planilha: de <b className="text-fg">{fmtD(config?.dataMin)}</b> a <b className="text-fg">{fmtD(config?.dataMax)}</b> · versão {config?.versaoDados}. As notas ficam em abas mensais (N_AAAA_MM) da planilha; imagens e anexos, na pasta “Portal Produtividade Unigás – Imagens” do Google Drive.
        </Card>
      </div>
    </div>
  );
}
