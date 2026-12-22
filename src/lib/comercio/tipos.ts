/** Tipos do Comércio (processos da Comgás – Carteira Porto/Unigás). */
import type { HabConfig } from '@/lib/habitado/tipos';

export type EtapaCom = 'CONTRATO' | 'ORCAMENTO' | 'DIMENSIONAMENTO' | 'AUTORIZACAO' | 'RAMAL' | 'ABRIGO' | 'INTERNA' | 'INTERLIGACAO' | 'TESTE' | 'LIGACAO' | 'CONVERSAO' | 'MED_ENVIADA' | 'APROVADA' | 'PAGA';
export type StatusEtapaCom = 'PENDENTE' | 'ANDAMENTO' | 'CONCLUIDO' | 'NA';
export type TipoCom = '' | 'COMERCIO' | 'ESCOLA_MUNICIPAL' | 'ESCOLA_ESTADUAL';
export type ModalidadeCom = '' | 'MICRO' | 'PACOTE_P' | 'PACOTE_M' | 'PACOTE_G' | 'PACOTE_GG' | 'DIFERIDA';
export type AbaCarteira = 'CARTEIRA' | 'ESCOLA_MICRO' | 'ESCOLA_INCENTIVADA';

export const ETAPAS_COM: { k: EtapaCom; r: string; /** Como se diz que a obra está parada nela. */ falta: string; curto: string; lado: 'COMGAS' | 'UNIGAS' }[] = [
  { k: 'CONTRATO', r: 'Contrato internalizado', falta: 'Aguardando contrato', curto: 'Contrato', lado: 'COMGAS' },
  { k: 'ORCAMENTO', r: 'Orçamento lançado', falta: 'Orçamento não lançado', curto: 'Orçamento', lado: 'COMGAS' },
  { k: 'DIMENSIONAMENTO', r: 'Dimensionamento do ramal', falta: 'Aguardando dimensionamento', curto: 'Dimens.', lado: 'COMGAS' },
  { k: 'AUTORIZACAO', r: 'Autorização', falta: 'Aguardando autorização', curto: 'Autoriz.', lado: 'COMGAS' },
  { k: 'RAMAL', r: 'Ramal executado', falta: 'Ramal a executar', curto: 'Ramal', lado: 'COMGAS' },
  { k: 'ABRIGO', r: 'Abrigo', falta: 'Falta o abrigo', curto: 'Abrigo', lado: 'UNIGAS' },
  { k: 'INTERNA', r: 'Interna', falta: 'Falta a interna', curto: 'Interna', lado: 'UNIGAS' },
  { k: 'INTERLIGACAO', r: 'Interligação (quando houver)', falta: 'Falta a interligação', curto: 'Interlig.', lado: 'UNIGAS' },
  { k: 'TESTE', r: 'Teste', falta: 'Falta o teste', curto: 'Teste', lado: 'UNIGAS' },
  { k: 'LIGACAO', r: 'Ligação', falta: 'Aguardando ligação', curto: 'Ligação', lado: 'COMGAS' },
  { k: 'CONVERSAO', r: 'Conversão', falta: 'Falta a conversão', curto: 'Conversão', lado: 'UNIGAS' },
  { k: 'MED_ENVIADA', r: 'Medição enviada', falta: 'Medição a enviar', curto: 'Med. env.', lado: 'UNIGAS' },
  { k: 'APROVADA', r: 'Medição aprovada', falta: 'Medição a aprovar', curto: 'Aprovada', lado: 'UNIGAS' },
  { k: 'PAGA', r: 'Medição paga', falta: 'Medição a receber', curto: 'Paga', lado: 'UNIGAS' },
];
export const ETAPAS_COMGAS = ETAPAS_COM.filter((e) => e.lado === 'COMGAS');
export const rotuloEtapaCom = (k: string) => ETAPAS_COM.find((e) => e.k === k)?.r ?? (k === 'FORA' ? 'Em tratativa (fora do fluxo)' : k);

export const ROTULO_ST_COM: Record<StatusEtapaCom, string> = { PENDENTE: 'Pendente', ANDAMENTO: 'Em andamento', CONCLUIDO: 'Concluída', NA: 'Não se aplica' };
export const ROTULO_TIPO_COM: Record<TipoCom, string> = { '': 'A confirmar', COMERCIO: 'Comércio', ESCOLA_MUNICIPAL: 'Escola municipal', ESCOLA_ESTADUAL: 'Escola estadual' };
export const ROTULO_MODALIDADE: Record<ModalidadeCom, string> = { '': 'A confirmar', MICRO: 'Micro Comércio', PACOTE_P: 'Pacote P', PACOTE_M: 'Pacote M', PACOTE_G: 'Pacote G', PACOTE_GG: 'Pacote GG', DIFERIDA: 'Diferida / Incentivada' };
export const ROTULO_ABA: Record<AbaCarteira, string> = { CARTEIRA: 'Carteira Geral', ESCOLA_MICRO: 'Escola Micro', ESCOLA_INCENTIVADA: 'Escola Incentivada' };

/** Campos que vêm da planilha da Comgás. */
export interface LinhaCarteira {
  id: string;
  aba: AbaCarteira;
  notaControle: string;
  or: string;
  infra: string;
  cliente: string;
  cnpj: string;
  celular: string;
  telefone: string;
  cep: string;
  endereco: string;
  numero: string;
  cidade: string;
  regiao: string;
  regiaoDet: string;
  tipo: TipoCom;
  micro: string;
  pacote: string;
  consultor: string;
  engenheiro: string;
  tecnico: string;
  sit: string;
  sitCod: string;
  sitRamal: string;
  sitInfra: string;
  execInfra: string | null;
  tecnicoInfra: string;
  obsAgenda: string;
  previsao: string | null;
  ramalAgendado: string | null;
  assinatura: string | null;
  criacao: string | null;
  validade: string | null;
  rvp: string;
}

export interface ObraCom extends LinhaCarteira {
  sitAnterior: string;
  /** Primeira importação em que esta situação apareceu. */
  sitDesde: string | null;
  primeira: string | null;
  ultima: string | null;
  /** Data em que deixou de aparecer na Carteira. */
  sumiu: string | null;
}

/** Campos lançados no portal (a importação nunca altera). */
export interface PortalCom {
  o: string;
  tipo: TipoCom;
  modalidade: ModalidadeCom;
  equipe: string;
  metragem: number | null;
  embutido: number | null;
  valor: number | null;
  fogao: string;
  localRamal: string;
  obs: string;
  em: string;
  por: string;
}
export const PORTAL_VAZIO = (o: string): PortalCom => ({ o, tipo: '', modalidade: '', equipe: '', metragem: null, embutido: null, valor: null, fogao: '', localRamal: '', obs: '', em: '', por: '' });

export interface RegEtapaCom {
  o: string;
  e: EtapaCom;
  s: StatusEtapaCom;
  data: string | null;
  resp: string;
  desde: string | null;
  em: string;
  por: string;
}

export interface CodigoCom {
  cod: string;
  descricao: string;
  /** Etapa da Comgás em que a obra está, ou FORA (tratativa). */
  etapa: EtapaCom | 'FORA';
  s: 'ANDAMENTO' | 'CONCLUIDO';
  origem: string;
}

export type TipoPendenciaCom = 'TIPO' | 'DATA' | 'REPETIDO' | 'SEM_ID' | 'CAMPO';
export interface PendenciaCom {
  tipo: TipoPendenciaCom;
  texto: string;
  detalhe?: string;
  o?: string;
  resolvida?: boolean;
}

export interface ComDados {
  obras: ObraCom[];
  portal: PortalCom[];
  etapas: RegEtapaCom[];
  historico: { o: string; em: string; de: string; para: string }[];
  codigos: CodigoCom[];
  pendencias: PendenciaCom[];
  regioes: string[];
  config: HabConfig;
  importacao: { em: string; por: string; arquivo: string; novos: number; atualizados: number; mudaram: number; sumiram: number; voltaram: number } | null;
  semDocumentos?: boolean;
  semTelefone?: boolean;
  semValores?: boolean;
}
