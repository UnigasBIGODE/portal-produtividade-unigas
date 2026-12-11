/**
 * Adequações por apartamento (Habitado): cadastro de unidades, OS de campo (F-132),
 * visitas sem execução e teste do ramal (F-010). Conteúdo conforme "OS digital – Adequações por apartamento".
 */

// ---------------------------------------------------------------- cadastro

export interface FichaObra {
  o: string;
  condominio: string;
  endSocial: string;
  endInstalacao: string;
  cidade: string;
  bairro: string;
  empresa: string;
  ramais: number | null;
  ruaRamal: string;
  ruaDireita: string;
  ruaEsquerda: string;
  vazao: string;
  pressaoRua: string;
  pressaoInterna: string;
  blocos: number | null;
  medidores: number | null;
  pontos: number | null;
  em?: string;
  por?: string;
}

export interface Unidade {
  id: string;
  o: string;
  bloco: string;
  andar: string;
  /** Ordem do andar (maior = mais alto). */
  ordemAndar: number;
  unidade: string;
  ordem: number;
}

export const FICHA_VAZIA = (o: string): FichaObra => ({ o, condominio: '', endSocial: '', endInstalacao: '', cidade: '', bairro: '', empresa: '', ramais: null, ruaRamal: '', ruaDireita: '', ruaEsquerda: '', vazao: '', pressaoRua: '', pressaoInterna: '', blocos: null, medidores: null, pontos: null });

export const CAMPOS_FICHA: { k: keyof FichaObra; r: string; num?: boolean }[] = [
  { k: 'condominio', r: 'Condomínio' },
  { k: 'endSocial', r: 'Endereço social' },
  { k: 'endInstalacao', r: 'Endereço de instalação' },
  { k: 'cidade', r: 'Cidade' },
  { k: 'bairro', r: 'Bairro' },
  { k: 'empresa', r: 'Empresa responsável' },
  { k: 'ramais', r: 'Quantidade de ramais', num: true },
  { k: 'ruaRamal', r: 'Rua do ramal' },
  { k: 'ruaDireita', r: 'Rua da direita do ramal' },
  { k: 'ruaEsquerda', r: 'Rua da esquerda do ramal' },
  { k: 'vazao', r: 'Vazão' },
  { k: 'pressaoRua', r: 'Pressão da rede rua' },
  { k: 'pressaoInterna', r: 'Pressão da rede interna' },
];

/** Ordem de um andar pelo nome: Subsolo < Térreo < Mezanino < 1º … < Cobertura. */
export function ordemDoAndar(nome: string): number {
  const s = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const n = /(\d+)/.exec(s);
  if (/SUBSOLO|GARAGEM/.test(s)) return -10 + (n ? -Number(n[1]) : 0);
  if (/TERREO|AREAS? COMUNS?/.test(s)) return 0;
  if (/MEZANINO|SOBRELOJA/.test(s)) return 0.5;
  if (/COBERTURA|ATICO|DUPLEX/.test(s)) return 1000;
  if (n) return Number(n[1]);
  return 0.1;
}

export interface LinhaGerador {
  bloco: string;
  andarIni: number;
  andarFim: number;
  finais: string;
  extras: string;
}

/** Andares 1 a 12 com finais "1,2" geram 11, 12 … 121, 122; extras entram no "Térreo / áreas comuns". */
export function gerarUnidades(o: string, l: LinhaGerador): Omit<Unidade, 'id'>[] {
  const out: Omit<Unidade, 'id'>[] = [];
  const finais = l.finais.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  const extras = l.extras.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
  extras.forEach((e, i) => out.push({ o, bloco: l.bloco, andar: 'Térreo / áreas comuns', ordemAndar: 0, unidade: e, ordem: i }));
  for (let a = Math.min(l.andarIni, l.andarFim); a <= Math.max(l.andarIni, l.andarFim); a++)
    finais.forEach((f, i) => out.push({ o, bloco: l.bloco, andar: a === 0 ? 'Térreo' : `${a}º Andar`, ordemAndar: a, unidade: `${a}${f}`, ordem: i }));
  return out;
}

// ---------------------------------------------------------------- leitura do checklist (PDF da Comgás)

const ROTULOS: Record<string, keyof FichaObra> = {
  'CONDOMINIO': 'condominio',
  'QUANTIDADE DE RAMAIS': 'ramais',
  'ENDERECO SOCIAL': 'endSocial',
  'RUA DO RAMAL': 'ruaRamal',
  'CIDADE': 'cidade',
  'RUA DA DIREITA DO RAMAL': 'ruaDireita',
  'RUA DA ESQUERDA DO RAMAL': 'ruaEsquerda',
  'ENDERECO DE INSTALACAO': 'endInstalacao',
  'VAZAO': 'vazao',
  'BAIRRO': 'bairro',
  'PRESSAO DA REDE RUA': 'pressaoRua',
  'PRESSAO DA REDE INTERNA': 'pressaoInterna',
  'EMPRESA RESPONSAVEL': 'empresa',
};
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const ANDAR = /^(TERREO|MEZANINO|SOBRELOJA|COBERTURA|ATICO|SUBSOLO\s*\d*|GARAGEM\s*\d*|\d+\s*[ºO°]?\s*ANDAR|\d+\s*[ºO°]?\s*PAVIMENTO)$/;

export interface ChecklistLido {
  ficha: Partial<FichaObra>;
  unidades: Omit<Unidade, 'id' | 'o'>[];
  avisos: string[];
}

/** Lê as linhas do PDF do checklist (rótulo na linha de cima, valor embaixo, colunas separadas por espaços largos). */
export function lerChecklist(linhas: string[]): ChecklistLido {
  const r: ChecklistLido = { ficha: {}, unidades: [], avisos: [] };
  const cel = (l: string) => l.split(/\s{3,}/).map((x) => x.trim()).filter(Boolean);
  let bloco = '';
  let esperandoBloco = false;
  for (let i = 0; i < linhas.length; i++) {
    const cs = cel(linhas[i]);
    if (!cs.length) continue;
    const s0 = sem(cs[0]);
    if (s0.startsWith('QUANTIDADE BLOCOS')) {
      const nums = cs.map((c) => Number(c.replace(',', '.'))).filter((n) => !isNaN(n));
      const t = sem(linhas[i]);
      const pega = (re: RegExp) => { const m = re.exec(t); return m ? Number(m[1]) : null; };
      r.ficha.blocos = pega(/BLOCOS:?\s+(\d+)/) ?? nums[0] ?? null;
      r.ficha.medidores = pega(/MEDIDORES:?\s+(\d+)/);
      r.ficha.pontos = pega(/CONSUMO\s+(\d+)/);
      continue;
    }
    if (s0.startsWith('NOME DOS BLOCOS')) {
      esperandoBloco = true;
      if (cs[1]) { bloco = cs[1]; esperandoBloco = false; }
      continue;
    }
    if (esperandoBloco) {
      if (/^DENOMINACAO/.test(s0)) continue;
      bloco = cs[0];
      esperandoBloco = false;
      continue;
    }
    if (ANDAR.test(sem(cs[0]))) {
      const andar = cs[0];
      const unis = cs.slice(1).join(',').split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean);
      unis.forEach((u, k) => r.unidades.push({ bloco: bloco || 'Único', andar, ordemAndar: ordemDoAndar(andar), unidade: u, ordem: k }));
      continue;
    }
    // rótulos: todos na linha (valores na de baixo) ou rótulo + valor na mesma linha
    const ks = cs.map((c) => ROTULOS[sem(c)]);
    if (ks.every(Boolean)) {
      const prox = cel(linhas[i + 1] ?? '');
      if (prox.length && !prox.some((c) => ROTULOS[sem(c)])) {
        // quando há menos valores que rótulos, o valor fica com o rótulo da mesma coluna mais à esquerda
        ks.forEach((k, j) => { if (prox[j] !== undefined) (r.ficha as Record<string, unknown>)[k!] = prox[j]; });
        i++;
      }
    } else if (ks[0] && cs[1] && !ROTULOS[sem(cs[1])]) (r.ficha as Record<string, unknown>)[ks[0]] = cs[1];
  }
  if (typeof r.ficha.ramais === 'string') r.ficha.ramais = Number(String(r.ficha.ramais).replace(/\D/g, '')) || null;
  if (!r.unidades.length) r.avisos.push('Nenhum andar com apartamentos foi encontrado no PDF.');
  if (r.ficha.pontos && r.unidades.length !== r.ficha.pontos) r.avisos.push(`O checklist informa ${r.ficha.pontos} pontos de consumo e foram lidas ${r.unidades.length} unidades — confira a prévia.`);
  return r;
}

// ---------------------------------------------------------------- OS de campo

export const MOTIVOS_AUSENCIA = ['Morador ausente', 'Sem responsável maior de idade', 'Morador não autorizou', 'Outro motivo'];

export const PERGUNTAS_RISCO = [
  { k: 'animais', r: 'Tem animais no local?' },
  { k: 'ventilacao', r: 'A ventilação está boa (janelas abertas)?' },
  { k: 'valvula', r: 'A válvula está fechada?' },
  { k: 'extintor', r: 'Está com o extintor de incêndio?' },
  { k: 'isolado', r: 'O ambiente está isolado e sinalizado?' },
  { k: 'inerte', r: 'A rede está inerte?' },
];

export const ATIVIDADES = [
  'Adequação para instalação de aquecedor',
  'Rebaixamento de ponto de consumo',
  'Substituição ou instalação de duto flexível',
  'Instalação de duto flexível, instalação ou troca de terminal',
  'Ventilação permanente superior ou inferior (venezianas, corte em vidro ou porta)',
  'Furo para chaminé em alvenaria',
  'Furo para chaminé em viga',
  'Interligação com instalação existente',
  'Porta quarto/cozinha (divisão de ambiente)',
  'Acesso ao registro do fogão',
  'Adequação de ponto do medidor',
  'Adequação para instalação de secadora',
  'Travamento de janela',
  'Abertura de ventilação em armários',
  'Adequação de ambiente: caixilhos',
  'Adequação de ambiente: portas',
  'Instalação da válvula',
  'Instalação de estabilizador',
  'Tubulação embutida',
  'Teste de estanqueidade',
];

export interface Material {
  k: string;
  grupo: string;
  nome: string;
  medida: string;
  /** Em metros (sobe de 0,5 em 0,5). */
  metro?: boolean;
  /** Medida a anotar (DN, Caps). */
  anotar?: boolean;
}
const M = (grupo: string, nome: string, medida: string, extra: Partial<Material> = {}): Material => ({ k: `${grupo}|${nome}|${medida}`, grupo, nome, medida, ...extra });
const CG = 'Cobre e galvanizado', FL = 'Flexíveis, conexões e válvulas', MC = 'Multicamadas';
export const MATERIAIS: Material[] = [
  M(CG, 'Abraçadeira PVC', '20mm'), M(CG, 'Abraçadeira PVC', '15mm'), M(CG, 'Abraçadeira para duto', 'DN a anotar', { anotar: true }), M(CG, 'Adaptador Dako reto', '1/2"'),
  M(CG, 'Aro de arremate', 'DN a anotar', { anotar: true }), M(CG, 'Bucha Brasil', '1/2"'), M(CG, 'Bucha de redução', '3/4" x 1/2"'), M(CG, 'Bucha de redução', '1/2" x 3/8"'),
  M(CG, 'Bucha Semmer', '1/2"'), M(CG, 'Conector BF', '15mm x 1/2"'), M(CG, 'Conector BM', '15mm x 1/2"'), M(CG, 'Cotovelo 45° BB', '15mm'), M(CG, 'Cotovelo 45° BB', '22mm'),
  M(CG, 'Cotovelo 90° BB', '15mm'), M(CG, 'Cotovelo 90° BF', '15mm x 1/2"'), M(CG, 'Cotovelo 90° BM', '15mm x 1/2"'), M(CG, 'Cotovelo 90° FF galvanizado', '1/2"'),
  M(CG, 'Cotovelo 90° MF galvanizado', '1/2"'), M(CG, 'Cotovelo NG', '1/2"'), M(CG, 'Duto corrugado aquecedor', 'DN a anotar', { anotar: true }),
  M(CG, 'Estabilizador de pressão Pe=750 Ps=220 mmca, 6 m³/h', '1/2"'),
  M(FL, 'Flexível metálico MF-300 gás – fogão', '1/2" x 1200'), M(FL, 'Flexível metálico MF-300 gás – aquecedor', '1/2" x 300'), M(FL, 'Flexível metálico MF-300 água – aquecedor', '1/2" x 300'),
  M(FL, 'Luva BB', '15mm'), M(FL, 'Luva galvanizada', '1/2"'), M(FL, 'Luva GE', '1/2" x 3/8"'), M(FL, 'Niple duplo latão', '1/2"'), M(FL, 'Caps', 'a anotar', { anotar: true }),
  M(FL, 'Parafuso e bucha S8', '8mm'), M(FL, 'Plug', '1/2"'), M(FL, 'Prolongador', '1/2" x 1/2"'), M(FL, 'TE BB', '15 x 15'), M(FL, 'Chapéu chinês', 'DN a anotar', { anotar: true }),
  M(FL, 'Terminal TEE', 'DN a anotar', { anotar: true }), M(FL, 'Tubo cobre classe E', '15mm', { metro: true }), M(FL, 'Válvula de esfera 90° angular M-F', '1/2"'),
  M(FL, 'Válvula de esfera 90° angular M-M', '1/2"'), M(FL, 'Válvula de esfera reta M-F', '1/2"'),
  M(MC, 'Cotovelo 90', '16mm'), M(MC, 'Cotovelo 90', '20mm'), M(MC, 'Cotovelo 90 R-F', '16mm x 1/2"'), M(MC, 'Cotovelo 90 R-F', '20mm x 1/2"'), M(MC, 'Cotovelo 90 R-M', '16mm x 1/2"'),
  M(MC, 'Cotovelo 90 R-M', '20mm x 1/2"'), M(MC, 'Conector R-F', '16mm x 1/2"'), M(MC, 'Conector R-F', '20mm x 1/2"'), M(MC, 'Conector R-M', '20mm x 1/2"'), M(MC, 'Conector R-F giratório', '20mm x 1/2"'),
  M(MC, 'Luva', '16mm'), M(MC, 'Luva', '20mm'), M(MC, 'Tee', '16mm'), M(MC, 'Tee', '20mm'), M(MC, 'Tubo multicamadas, bobina 100 m', '16mm', { metro: true }), M(MC, 'Tubo multicamadas, bobina 100 m', '20mm', { metro: true }),
];

export const APARELHOS_OS = [
  { k: 'fogao', r: 'Fogão' },
  { k: 'forno', r: 'Forno' },
  { k: 'secadora', r: 'Secadora' },
  { k: 'aquecedor', r: 'Aquecedor' },
] as const;
export const BOCAS = ['2', '4', '5', '6', 'Piso', 'Embutido'];
export const SATISFACAO = ['Ótimo', 'Bom', 'Regular', 'Ruim'];

export type Resposta = 'SIM' | 'NAO' | 'NA';

export interface DadosOS {
  tipoGas: 'P13' | 'Central' | '';
  executada: boolean | null;
  inicio: string; // AAAA-MM-DDTHH:mm
  fim: string;
  // visita sem execução
  motivo: string;
  detalhes: string;
  // adequação
  risco: Record<string, Resposta>;
  atividades: string[];
  materiais: Record<string, { q: number; medida?: string }>;
  aparelhos: Record<string, { marca: string; modelo: string; estado: string; bocas?: string; vazao?: string; diamBoca?: string; diamDuto?: string }>;
  estanq: { unidade: 'mmca' | 'bar' | ''; p1: string; i1: string; f1: string; p2: string; i2: string; f2: string; resultado: 'Aprovado' | 'Reprovado' | ''; manometro: string };
  isometricoModo: 'foto' | 'desenho';
  satisfacao: string;
  clienteNome: string;
  clienteComentario: string;
  instaladorNome: string;
  problemas: string;
  supUnigas: boolean | null;
  supUnigasNome: string;
  supComgas: boolean | null;
  supComgasNome: string;
}

export const OS_VAZIA = (): DadosOS => ({
  tipoGas: '',
  executada: null,
  inicio: '',
  fim: '',
  motivo: '',
  detalhes: '',
  risco: {},
  atividades: [],
  materiais: {},
  aparelhos: {},
  estanq: { unidade: '', p1: '', i1: '', f1: '', p2: '', i2: '', f2: '', resultado: '', manometro: '' },
  isometricoModo: 'foto',
  satisfacao: '',
  clienteNome: '',
  clienteComentario: '',
  instaladorNome: '',
  problemas: '',
  supUnigas: null,
  supUnigasNome: '',
  supComgas: null,
  supComgasNome: '',
});

/** Chaves de mídia: foto da porta, isométrico, assinaturas. */
export type ChaveMidia = 'porta' | 'isometrico' | 'assCliente' | 'assInstalador' | 'assSupUnigas' | 'assSupComgas' | 'assResponsavel';

export interface Complemento {
  em: string;
  por: string;
  texto: string;
}

export interface Visita {
  id: string;
  o: string;
  u: string;
  executada: boolean;
  motivo: string;
  inicio: string;
  fim: string;
  instalador: string;
  instaladorId?: string;
  enviadoEm: string;
  dados: DadosOS;
  midias: Partial<Record<ChaveMidia, string>>;
  complementos: Complemento[];
}

export type SituacaoUnidade = { s: 'FEITA' | 'AUSENCIA' | 'PENDENTE'; texto: string; visitas: number };

/** Feita (última visita executada), Com ausência (visitas sem execução), Pendente (sem visita). */
export function situacaoUnidade(visitas: Visita[]): SituacaoUnidade {
  if (!visitas.length) return { s: 'PENDENTE', texto: 'Pendente', visitas: 0 };
  const ord = [...visitas].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const i = ord.findIndex((v) => v.executada);
  if (i >= 0) return { s: 'FEITA', texto: i === 0 ? 'Feita' : `Feita na ${i + 1}ª visita`, visitas: ord.length };
  return { s: 'AUSENCIA', texto: `Ausência ${ord.length}x`, visitas: ord.length };
}

export interface ResumoApto {
  o: string;
  unidades: number;
  feitas: number;
  ausencia: number;
  pendentes: number;
  ramais: number;
  ramaisFeitos: number;
  ramaisEnviados: number;
}

// ---------------------------------------------------------------- teste do ramal (F-010)

export const UNIDADES_PRESSAO = ['bar', 'kPa', 'kgf/cm²', 'mmca'];

export interface DadosRamal {
  construtora: string;
  cnpj: string;
  cep: string;
  data: string;
  os: string;
  inicio: string;
  termino: string;
  pressaoTrabalho: string;
  unTrabalho: string;
  pressaoTeste: string;
  unTeste: string;
  vazamento: 'Não houve' | 'Houve' | '';
  manometro: string;
  tecnico: string;
  responsavelNome: string;
  responsavelFuncao: string;
}

export interface Ramal {
  id: string;
  o: string;
  n: number;
  dados: DadosRamal;
  midias: Partial<Record<ChaveMidia, string>>;
  status: 'REALIZADO' | 'ENVIADO';
  por: string;
  em: string;
  enviadoEm?: string;
  enviadoPor?: string;
}

export const RAMAL_VAZIO = (): DadosRamal => ({ construtora: 'Unigás Ltda', cnpj: '', cep: '', data: '', os: '', inicio: '', termino: '', pressaoTrabalho: '', unTrabalho: '', pressaoTeste: '', unTeste: '', vazamento: '', manometro: '', tecnico: '', responsavelNome: '', responsavelFuncao: '' });

export interface DadosApartamentos {
  ficha: FichaObra | null;
  unidades: Unidade[];
  visitas: Visita[];
  ramais: Ramal[];
}

/** Pacote para o campo (OS de campo), com obras, unidades e situação, guardado no aparelho. */
export interface PacoteCampo {
  em: string;
  obras: { o: string; nome: string; municipio: string; condominio: string; endereco: string; cidade: string; ramais: number | null }[];
  unidades: Unidade[];
  situacao: Record<string, SituacaoUnidade>;
  supervisores: string[];
}

export const uuid = () =>
  (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });
