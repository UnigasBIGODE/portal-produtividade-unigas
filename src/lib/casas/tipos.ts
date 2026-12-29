/** Casas/Ramal: medição de Ramal e de Interna e Ligação. */
export type Regiao = 'INTERIOR' | 'VALE';
export type Servico = 'RAMAL' | 'INTERNA';
export const ROTULO_SERV: Record<Servico, string> = { RAMAL: 'Ramal', INTERNA: 'Interna e Ligação' };
export const ROTULO_REG: Record<string, string> = { INTERIOR: 'Interior', VALE: 'Vale', '': '—' };

export interface NotaCas {
  nota: string;
  reg: Regiao | '';
  endereco: string;
  cidade: string;
  segmento: string;
  pacote: string;
  lado: string;
  /** Datas de execução pela programação (ou pela planilha de medição). */
  ramal: string | null;
  interna: string | null;
  ligacao: string | null;
  /** "Status usuário" do SAP e de quando é (2026-12 ou 2026-12-29). */
  sap: string;
  sapRef: string;
  /** ID de Ramal da extração do SAP. */
  id: string;
  /** ID que está escrito na base da planilha de medição (fórmula). */
  idPlan: string;
  gId: string;
  gStatus: string;
  gTipo: string;
  gPressao: string;
  gDiam: string;
  gRef: string;
}
export const NOTA_VAZIA = (nota: string): NotaCas => ({ nota, reg: '', endereco: '', cidade: '', segmento: '', pacote: '', lado: '', ramal: null, interna: null, ligacao: null, sap: '', sapRef: '', id: '', idPlan: '', gId: '', gStatus: '', gTipo: '', gPressao: '', gDiam: '', gRef: '' });

export interface ItemCas {
  nota: string;
  serv: Servico;
  mes: string;
  reg: Regiao;
  data: string | null;
  cod: string;
  descr: string;
  qtd: number | null;
  preco: number | null;
  total: number | null;
  lecom: string;
  linha: number;
}
export interface LecomCas {
  lecom: string;
  abertura: string | null;
  competencia: string;
  segmento: string;
  servico: string;
  reg: Regiao | '';
  etapa: string;
  responsavel: string;
  qtd: number | null;
  valor: number | null;
  vencimento: string | null;
  status: string;
}
export interface PortalCas { k: string; lecom: string; verificado: boolean; obs: string; em: string; por: string }
export interface PendenciaCas { fonte: string; tipo: string; texto: string; detalhe?: string; nota?: string; resolvida?: boolean }
export interface CasDados {
  notas: NotaCas[];
  itens: ItemCas[];
  lecoms: LecomCas[];
  portal: PortalCas[];
  pendencias: PendenciaCas[];
  desde: string;
  importacoes: { em: string; por: string; arquivos: string }[];
}

export type Situacao = 'PAGO' | 'COM_LECOM' | 'LECOM_FORA' | 'PRONTO' | 'CONFERIR' | 'SEM_ID' | 'SAP_PENDENTE' | 'SEM_SAP';
export const SITUACOES: { k: Situacao; r: string; dica: string; tom: 'success' | 'info' | 'brand' | 'warning' | 'danger' | 'neutral' }[] = [
  { k: 'PRONTO', r: 'Pronto para medir', dica: 'Executado, liberado no SAP e, no ramal, com ID', tom: 'info' },
  { k: 'CONFERIR', r: 'Conferir se já foi medido', dica: 'Está liberado e já apareceu numa planilha de medição, mas sem Lecom', tom: 'warning' },
  { k: 'SEM_ID', r: 'Ramal sem ID', dica: 'Liberado no SAP, mas sem ID no SAP nem no GESC', tom: 'danger' },
  { k: 'SAP_PENDENTE', r: 'SAP não liberado', dica: 'O status não é EXEC, RCAD nem REXE', tom: 'neutral' },
  { k: 'SEM_SAP', r: 'Falta o status do SAP', dica: 'Executado na programação, mas sem extração do SAP', tom: 'neutral' },
  { k: 'COM_LECOM', r: 'Com Lecom, a receber', dica: 'Já está numa medição que ainda não foi finalizada', tom: 'neutral' },
  { k: 'LECOM_FORA', r: 'Lecom fora do controle', dica: 'Tem Lecom, mas ele não está no controle: não dá para saber se foi pago', tom: 'warning' },
  { k: 'PAGO', r: 'Pago', dica: 'O Lecom está como Finalizado no controle', tom: 'success' },
];
export const infoSit = (s: Situacao) => SITUACOES.find((x) => x.k === s)!;
