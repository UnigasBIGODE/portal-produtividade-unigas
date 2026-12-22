import { useState } from 'react';
import { useTitulo } from '@/hooks/queries';
import { useCom } from '@/context/ComercioContext';
import { fmtD } from '@/lib/datas';
import { fmtDataHora, fmtInt } from '@/lib/utils';
import { ROTULO_MODALIDADE, ROTULO_TIPO_COM } from '@/lib/comercio/tipos';
import { enderecoCom, type ObraCalc } from '@/lib/comercio/calculos';
import { TabelaDados } from '@/components/TabelaDados';
import { ChartCard } from '@/components/ChartCard';
import { Badge, PageHeader } from '@/components/ui';
import { BotoesExportar } from '@/pages/habitado/comum';
import { AvisoSimulacaoCom, DiasCom, EstadoCom, SeloSumiu, useFiltrosCom, VerComoCom } from './comum';
import { ObraDetalheCom } from './ObraDetalhe';

export default function ObrasCom() {
  useTitulo('Obras · Comércio');
  const { dados, pode } = useCom();
  const { linhas, barra } = useFiltrosCom();
  const [aberta, setAberta] = useState<string | null>(null);
  const imp = dados?.importacao;
  return (
    <>
      <AvisoSimulacaoCom />
      <PageHeader
        eyebrow="Comércio"
        title="Obras"
        subtitle={imp ? `Carteira atualizada em ${fmtDataHora(imp.em)}. Clique numa obra para ver e completar os dados.` : 'Processos da Comgás por Processo ID.'}
        actions={
          <>
            <VerComoCom />
            <BotoesExportar
              nome="comercio-obras"
              abas={() => [{
                nome: 'Obras',
                linhas: linhas.map((x) => ({
                  'Processo ID': x.o.id,
                  Cliente: x.o.cliente,
                  ...(pode('documentos') ? { 'CPF/CNPJ': x.o.cnpj } : {}),
                  ...(pode('telefone') ? { Celular: x.o.celular, Telefone: x.o.telefone } : {}),
                  Endereço: x.o.endereco, Número: x.o.numero, Cidade: x.o.cidade, Região: x.o.regiao,
                  Tipo: ROTULO_TIPO_COM[x.tipo], Modalidade: ROTULO_MODALIDADE[x.p.modalidade], 'Pacote (Carteira)': x.o.pacote,
                  'Nota de Controle': x.o.notaControle, 'Nota de Orçamento (OR)': x.o.or, 'Nota de Infra': x.o.infra,
                  Consultor: x.o.consultor, Engenheiro: x.o.engenheiro, 'Técnico Comgás': x.o.tecnico,
                  'Situação Comgás': x.o.sit, 'Etapa atual': x.rotuloAtual, 'Dias parada': x.dias, 'Contado desde a 1ª importação': x.desdeImportacao ? 'sim' : '',
                  'Previsão de ligação': x.o.previsao ?? '', 'Ramal agendado': x.o.ramalAgendado ?? '', 'Validade da autorização': x.o.validade ?? '',
                  Equipe: x.p.equipe, 'Metragem (m)': x.p.metragem ?? '', ...(pode('valores') ? { 'Valor (R$)': x.p.valor ?? '' } : {}),
                  Fogão: x.p.fogao, 'Local do ramal': x.p.localRamal, Observação: x.p.obs, 'Fora da Carteira desde': x.o.sumiu ?? '',
                })),
              }]}
            />
          </>
        }
      />
      <EstadoCom>
        {barra}
        <ChartCard title={`${fmtInt(linhas.length)} ${linhas.length === 1 ? 'obra' : 'obras'}`} description={dados && `Dias parada: verde até ${dados.config.amarelo - 1} · amarelo ${dados.config.amarelo} a ${dados.config.vermelho - 1} · vermelho ${dados.config.vermelho} ou mais (as mesmas cores do Habitado) · “+” = contado desde a 1ª importação, pode ser mais`}>
          <TabelaDados<ObraCalc>
            linhas={linhas}
            chave={(x) => x.o.id}
            ordemInicial={{ k: 'dias', d: -1 }}
            alturaMax={720}
            colunas={[
              {
                k: 'obra', rotulo: 'Obra', valor: (x) => x.o.cliente,
                celula: (x) => (
                  <button onClick={() => setAberta(x.o.id)} className="max-w-[270px] text-left hover:text-brand">
                    <span className="block truncate font-semibold">{x.o.cliente || '(sem nome)'}</span>
                    <span className="block truncate text-[12.5px] text-muted">{x.o.id} · {enderecoCom(x.o)}</span>
                    <SeloSumiu x={x} />
                  </button>
                ),
              },
              { k: 'cid', rotulo: 'Cidade', valor: (x) => x.o.cidade, esconder: 'lg' },
              { k: 'tipo', rotulo: 'Tipo', valor: (x) => x.tipo, celula: (x) => (x.tipo ? <Badge tom={x.tipo === 'COMERCIO' ? 'neutral' : 'info'}>{ROTULO_TIPO_COM[x.tipo]}</Badge> : <Badge tom="warning">A confirmar</Badge>), esconder: '2xl' },
              { k: 'pac', rotulo: 'Pacote', valor: (x) => x.o.pacote, celula: (x) => <span title="Como está na Carteira">{x.o.pacote || (x.o.aba === 'ESCOLA_INCENTIVADA' ? 'Incentivada' : '—')}</span>, esconder: '2xl' },
              { k: 'etapa', rotulo: 'Etapa atual', valor: (x) => x.rotuloAtual, celula: (x) => (
                <span className="block max-w-[220px]">
                  <span className="block font-semibold">{x.trad ? x.rotuloAtual : <Badge tom="warning">Código a confirmar</Badge>}</span>
                  <span className="block truncate text-[12px] text-muted" title={x.o.sit}>{x.o.sit}</span>
                </span>
              ) },
              { k: 'dias', rotulo: 'Parada há', valor: (x) => (x.atual || x.fora ? x.dias : -1), celula: (x) => <DiasCom x={x} /> },
              { k: 'prev', rotulo: 'Prev. ligação', valor: (x) => x.o.previsao ?? '', celula: (x) => fmtD(x.o.previsao), esconder: 'xl' },
              { k: 'ramal', rotulo: 'Ramal agend.', valor: (x) => x.o.ramalAgendado ?? '', celula: (x) => fmtD(x.o.ramalAgendado), esconder: '2xl' },
              { k: 'eq', rotulo: 'Equipe', valor: (x) => x.p.equipe, celula: (x) => x.p.equipe || <span className="text-muted">—</span>, esconder: '2xl' },
            ]}
          />
        </ChartCard>
      </EstadoCom>
      <ObraDetalheCom id={aberta} fechar={() => setAberta(null)} />
    </>
  );
}
