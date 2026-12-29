export type Perfil = 'ADMIN' | 'USUARIO';
export type Contrato = 'INTERIOR' | 'VALE';
export const CONTRATOS: Contrato[] = ['INTERIOR', 'VALE'];

export type Area = 'PRODUTIVIDADE' | 'HABITADO' | 'COMERCIO' | 'CASAS';
export type PerfilHab = 'ADMIN' | 'COORDENACAO' | 'SUPERVISOR' | 'ADMINISTRATIVO' | 'ENCARREGADO' | 'LIGACAO' | 'INSTALADOR';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  contratos: Contrato[];
  foto?: string;
  /** Áreas do portal que a pessoa acessa (admin geral: todas). */
  areas?: Area[];
  /** Perfil dentro do Habitado (null se não acessa). */
  perfilHab?: PerfilHab | null;
  /** Perfil no Comércio: o mesmo do Habitado, com a área liberada à parte (null se não acessa). */
  perfilCom?: PerfilHab | null;
  /** Acessa Casas/Ramal (equipe de medição). */
  casas?: boolean;
  /** Inicial do encarregado no cronograma (J, F, RN, T, JR…). */
  encarregado?: string;
  /** Administrador geral (vê todas as áreas e gerencia usuários). */
  super?: boolean;
}

export interface UltimaImportacao {
  data: string;
  arquivo: string;
  tipo: string;
  novas: number;
  atualizadas: number;
  por: string;
}

export interface ConfigPublica {
  nomePortal: string;
  cicloDia: number;
  ufPadrao: string;
  emailSuporte: string;
  metaNexecPct: number;
  dataMin: string | null;
  dataMax: string | null;
  ultimaImportacao: UltimaImportacao | null;
  versaoDados: string;
}

export interface Sessao {
  token?: string;
  usuario: Usuario;
  config: ConfigPublica;
}

/** Nota de serviço (já decodificada no navegador). */
export interface Nota {
  n: string; // número da nota
  d: string; // data AAAA-MM-DD
  c: Contrato;
  s: 'EXEC' | 'NEXEC';
  t: string; // tipo de serviço
  ci: string; // cidade
  g: string; // gasista
  sg: string; // seguimento
  m: string; // motivo NEXEC
  /** Valor unitário pago pela Comgás por este tipo de serviço (NaN = sem preço cadastrado). */
  v: number;
  /** Serviços executados ("descrição×qtd|…"), das abas "COM SERVIÇO". */
  sv?: string;
  /** Serviços da nota sem preço cadastrado. */
  vf?: string[];
  /** Valor estimado (NEXEC: média das EXEC do mesmo tipo e contrato). */
  ve?: boolean;
  _q?: string;
}

export interface Custo {
  id: string;
  gasista: string;
  contrato: Contrato;
  inicio: string;
  fim: string;
  salario: number;
  combustivel: number;
  pedagio: number;
  outras: number;
  meta: number;
  atualizado_em?: string;
  atualizado_por?: string;
}

/** Resposta compacta da ação "dados". */
export interface DadosBrutos {
  de: string;
  ate: string;
  dic: string[];
  linhas: [string, string, 0 | 1, 0 | 1, number, number, number, number, number, number?][];
  custos: Custo[];
  precos: Preco[];
  geradoEm: string;
  config: ConfigPublica;
}

export interface Dados {
  de: string;
  ate: string;
  notas: Nota[];
  custos: Custo[];
  precos: Preco[];
  geradoEm: string;
}

/** Valor pago pela Comgás por tipo de serviço (contrato e vigência opcionais). */
export interface Preco {
  id: string;
  tipo: string;
  contrato: '' | Contrato;
  valor: number;
  inicio: string;
  fim: string;
  atualizado_em?: string;
  atualizado_por?: string;
  /** Código SAP do serviço (tabela do aditivo). */
  cod?: string;
  /** SERVICO = preço por serviço executado; NOTA (padrão) = preço por tipo de nota. */
  base?: 'NOTA' | 'SERVICO';
}

export interface Gasista {
  nome: string;
  contrato: string;
  foto?: string;
  observacao: string;
  anexos: number;
}

export interface Anexo {
  id: string;
  gasista: string;
  nome: string;
  mime: string;
  descricao: string;
  criado_em: string;
  criado_por: string;
}

export interface MunicipioManual {
  cidade: string;
  uf: string;
  lat: number;
  lng: number;
}

export interface Importacao {
  id: string;
  data: string;
  usuario: string;
  tipo: string;
  arquivo: string;
  linhas: number;
  novas: number;
  atualizadas: number;
  ignoradas: number;
  de: string;
  ate: string;
}

export interface UsuarioAdmin extends Usuario {
  contratosBrutos: string;
  areasBrutas?: string;
  ativo: boolean;
  temSenha: boolean;
  criado_em: string | null;
  ultimo_acesso: string | null;
}

/** Filtros globais (valem em todas as telas). */
export interface Filtros {
  de: string; // '' = desde o início dos dados
  ate: string; // '' = até o fim dos dados
  c: 'all' | Contrato;
  s: 'all' | 'EXEC' | 'NEXEC';
  sg: string; // 'all' ou seguimento
  ci: string; // 'all' ou município
  q: string;
  g: string | null; // gasista (clique nos gráficos)
  t: string | null; // tipo de serviço (clique nos gráficos)
}

export const FILTROS_PADRAO: Filtros = { de: '', ate: '', c: 'all', s: 'all', sg: 'all', ci: 'all', q: '', g: null, t: null };

/** Placa de carro com o gasista que estava com ela num período (fim vazio = até hoje). */
export interface Placa {
  id: string;
  placa: string;
  gasista: string;
  inicio: string;
  fim: string;
  obs: string;
  atualizado_em?: string;
  atualizado_por?: string;
}
