/** Habitado (Prédios): obras do cronograma LNC, etapas, BMs, avanço e ligações. */
export type Regiao = 'INTERIOR' | 'VALE';
export type StatusObra = 'PLANEJADA' | 'AGUARDANDO_NOTA' | 'EM_INFRA' | 'LIGACAO' | 'POS_OBRA' | 'ENCERRADA';
export type StatusEtapa = 'PENDENTE' | 'ANDAMENTO' | 'CONCLUIDO' | 'NA';

export const STATUS_OBRA: { v: StatusObra; r: string }[] = [
  { v: 'PLANEJADA', r: 'Planejada' },
  { v: 'AGUARDANDO_NOTA', r: 'Aguardando nota de infra' },
  { v: 'EM_INFRA', r: 'Em infra' },
  { v: 'LIGACAO', r: 'Ligação' },
  { v: 'POS_OBRA', r: 'Pós-obra administrativo' },
  { v: 'ENCERRADA', r: 'Encerrada' },
];
export const ROTULO_STATUS = Object.fromEntries(STATUS_OBRA.map((s) => [s.v, s.r])) as Record<StatusObra, string>;

export const TIPOLOGIAS = ['P13', 'CI', 'CC', 'HOOT'] as const;
export const APARELHOS = ['FG', 'FG+AQ'] as const;

/** Siglas do cronograma (coluna ENC. e células diárias). */
export const ENCARREGADOS: Record<string, { nome: string; obs?: string }> = {
  W: { nome: 'Wagner Andrade' },
  J: { nome: 'Jean Francisco' },
  JR: { nome: 'José Rafael', obs: 'ligação' },
  T: { nome: 'Thales', obs: 'terceiro' },
  F: { nome: 'Osair Fernando' },
  RN: { nome: 'Rodrigo Nunes', obs: 'Vale' },
  R: { nome: 'R (a confirmar)' },
};
export const nomeEnc = (s: string) => (s ? ENCARREGADOS[s]?.nome ?? s : 'Sem encarregado');

export interface Obra {
  id: string;
  /** Nota de Controle (chave). Vazia nas obras com chave provisória. */
  nc: string;
  provisoria: boolean;
  endereco: string;
  numero: string;
  udas: number | null;
  tipologia: string;
  aparelhos: string;
  gasOn: string | null;
  ligacao: string | null;
  /** "OK", data ISO ou vazio. */
  ramal: string;
  rp: string;
  mat: string;
  proj: string;
  docu: string;
  artFinal: string;
  municipio: string;
  notaInfra: string;
  enc: string;
  regiao: Regiao;
  /** Bloco da planilha onde a obra está (o 2º bloco da aba é o Vale). */
  bloco: Regiao;
  abas: number[];
  condominio: string;
  tecnico: string;
  status: StatusObra;
  statusOrigem: 'controle' | 'cronograma' | 'manual';
}

/** Código de um dia no cronograma (I, IC, AI, número de ligações…). */
export interface DiaObra {
  o: string;
  d: string;
  c: string;
}

export interface MetaMes {
  ano: number;
  regiao: Regiao;
  mes: number;
  /** Rótulo da célula de meta: BP (2026) ou EST (2027). */
  rotulo: string;
  bp: number | null;
  realizado: number | null;
  lg: number | null;
}

export const ETAPAS = [
  { k: 'NOTA_INFRA', r: 'Nota de infra recebida', resp: '' },
  { k: 'ART_INICIO', r: 'ART de início solicitada', resp: 'Felipe Ventrilho / Felipe Moreira', adm: true },
  { k: 'CARTA', r: 'Carta de Passagem', resp: 'Wagner Andrade' },
  { k: 'PASTA', r: 'Pasta de obra montada', resp: 'Felipe Ventrilho / Felipe Moreira', adm: true },
  { k: 'MATERIAIS', r: 'Lista de materiais enviada à DHL', resp: 'Felipe Ventrilho / Felipe Moreira', adm: true },
  { k: 'AVISOS', r: 'Avisos enviados', resp: 'Felipe Ventrilho / Felipe Moreira', adm: true },
  { k: 'ABRIGOS', r: 'Pedido de abrigos', resp: 'Felipe Ventrilho / Felipe Moreira', adm: true },
  { k: 'INFRA_INI', r: 'Infra iniciada', resp: '' },
  { k: 'INFRA_FIM', r: 'Infra finalizada', resp: '' },
  { k: 'PASTA_DEV', r: 'Pasta devolvida (encarregado)', resp: '' },
  { k: 'DOC_CONF', r: 'Documentação conferida', resp: 'Felipe Ventrilho / Felipe Moreira', adm: true },
  { k: 'CAD', r: 'CAD + laudo + ART final', resp: 'Felipe Ventrilho', adm: true },
  { k: 'ENVIO', r: 'Enviado ao cliente/Comgás', resp: 'Felipe Ventrilho', adm: true },
] as const;
export type EtapaKey = (typeof ETAPAS)[number]['k'];

export interface EtapaObra {
  o: string;
  e: EtapaKey;
  s: StatusEtapa;
  data: string | null;
  resp: string;
  /** Desde quando está no status atual (para os dias parados). */
  desde: string;
  em?: string;
  por?: string;
}

export const ETAPAS_BM = [
  { k: 'INFRA_FIM', r: 'Infra finalizada' },
  { k: 'DADOS', r: 'Dados do BM recebidos' },
  { k: 'MONTADO', r: 'BM montado (Felipe M.)' },
  { k: 'VALIDACAO', r: 'Validação do Wagner' },
  { k: 'ENVIADO', r: 'BM enviado à Comgás' },
  { k: 'APROVADO', r: 'BM aprovado' },
  { k: 'PAGO', r: 'Pago' },
] as const;
export type EtapaBM = (typeof ETAPAS_BM)[number]['k'];

export interface BM {
  id: string;
  o: string;
  /** Mês de competência (AAAA-MM). */
  competencia: string;
  etapa: EtapaBM;
  datas: Partial<Record<EtapaBM, string>>;
  resp: string;
  orcado: number | null;
  realizado: number | null;
  pendente: number | null;
  saldo: number | null;
  valorAtualizado: number | null;
  valorPago: number | null;
  aCobrar: number | null;
  compensaObra: string;
  compensaValor: number | null;
  obs: string;
  origem: 'controle' | 'planilha' | 'manual';
  /** Endereço como veio da planilha de BMs (para o vínculo manual). */
  enderecoOrigem?: string;
  vinculo: 'auto' | 'manual' | 'pendente';
  desde: string;
}

export const GRUPOS_AVANCO = [
  { k: 'TUB', r: 'Tubulação', itens: 'Ramal, prumada, instalação interna (construir/reparar), embutir/enterrar, calha, isolamento, pintura, equipotencialização, aterramento, válvulas, descomissionamento de rede' },
  { k: 'ABR', r: 'Abrigo, quadro, regulagem e medição', itens: 'Abrigos de medidor e regulador, quadro de medidores, portas, reguladores, by-pass, medidor, estabilizador, sensor' },
  { k: 'ADQ', r: 'Adequações e serviços adicionais', itens: 'Ventilação, exaustão, adequação para aquecedor, sondagem, furos, acessos, escada, corrimão, teste de estanqueidade, P13/P45' },
  { k: 'LIG', r: 'Ligação', itens: 'Conversão e ligação de aparelhos, abertura de gás' },
] as const;
export type GrupoAvanco = (typeof GRUPOS_AVANCO)[number]['k'];

export interface Avanco {
  id: string;
  o: string;
  grupos: Partial<Record<GrupoAvanco, number>>;
  extras: { item: string; justificativa: string }[];
  obs: string;
  por: string;
  em: string;
  situacao: 'PENDENTE' | 'APROVADO' | 'DEVOLVIDO';
  revisao?: string;
  revisadoPor?: string;
}

export const MOTIVOS_NAO_LIGACAO = ['Morador ausente', 'Recusa', 'Pendência do condomínio', 'Passou para ATM', 'Outro'];

export interface LancLigacao {
  id: string;
  o: string;
  d: string;
  programado: number;
  realizado: number;
  motivos: Partial<Record<string, number>>;
  obs: string;
  por: string;
  em: string;
}

export interface Pendencia {
  tipo: 'CODIGO' | 'SEM_NC' | 'ENCARREGADO' | 'CABECALHO' | 'META' | 'REGIAO' | 'CONTROLE' | 'DUPLICADA' | 'CAMPO';
  texto: string;
  detalhe?: string;
  o?: string;
  fonte?: 'cronograma' | 'controle' | 'bms';
  resolvida?: boolean;
}

export interface HabConfig {
  amarelo: number;
  vermelho: number;
}

export interface HabDados {
  obras: Obra[];
  dias: DiaObra[];
  metas: MetaMes[];
  etapas: EtapaObra[];
  bms: BM[];
  avancos: Avanco[];
  ligacoes: LancLigacao[];
  pendencias: Pendencia[];
  config: HabConfig;
  importacao: { em: string; por: string; arquivos: string; resumo: string } | null;
  /** Contadores das adequações por apartamento, por obra. */
  aptos?: import('./adequacao').ResumoApto[];
  /** O servidor tirou os valores em R$ (perfil sem acesso a valores). */
  semValores?: boolean;
}
