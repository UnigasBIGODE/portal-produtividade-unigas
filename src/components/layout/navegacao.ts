import { ArrowLeftRight, Car, FileCheck2, House, Store,
  BadgeDollarSign, Bell, Building, ClipboardPen, DoorOpen, Building2, ClipboardList, Columns3, Contact, Flame, Gauge, HardHat, LayoutDashboard, Link2, ListChecks, MapPin, MapPinned, PlugZap, Receipt, SlidersHorizontal, Upload, UserCog, Users, UsersRound, Wallet,
} from 'lucide-react';
import type { Area, PerfilHab } from '@/lib/types';

export interface ItemNav {
  to: string;
  label: string;
  icon: typeof Users;
  end?: boolean;
  descricao?: string;
  /** Perfis do Habitado que veem o item (vazio = todos). */
  perfis?: PerfilHab[];
}

export const AREAS_INFO: Record<Area, { rotulo: string; curto: string; inicio: string; icon: typeof Users; descricao: string }> = {
  PRODUTIVIDADE: { rotulo: 'AT', curto: 'AT', inicio: '/', icon: Gauge, descricao: 'Gasistas, notas EXEC/NEXEC, custos e receita' },
  HABITADO: { rotulo: 'Habitado (Prédios)', curto: 'Habitado', inicio: '/habitado', icon: Building2, descricao: 'Obras, etapas, medição (BM) e ligações' },
  COMERCIO: { rotulo: 'Comércio', curto: 'Comércio', inicio: '/comercio', icon: Store, descricao: 'Processos da Comgás, etapas e Carteira' },
  CASAS: { rotulo: 'Casas/Ramal', curto: 'Casas/Ramal', inicio: '/casas', icon: House, descricao: 'Medição de Ramal, Interna e Ligação' },
};

export const MENU: ItemNav[] = [
  { to: '/', label: 'Visão geral', icon: LayoutDashboard, end: true, descricao: 'KPIs, evolução, custos e eficiência' },
  { to: '/mapa', label: 'Mapa de calor', icon: Flame, descricao: 'Gasista › cidade › seguimento e mapa' },
  { to: '/gasistas', label: 'Gasistas', icon: Users, descricao: 'Ranking de produtividade e custos' },
  { to: '/comparativo', label: 'Contrato × período', icon: Columns3, descricao: 'INTERIOR e VALE por ciclo, mês, semana ou dia' },
  { to: '/municipios', label: 'Municípios e serviços', icon: MapPin, descricao: 'Cidades, seguimentos e tipos de serviço' },
];

const GESTAO: PerfilHab[] = ['ADMIN', 'COORDENACAO', 'SUPERVISOR', 'ADMINISTRATIVO'];

export const MENU_HAB: ItemNav[] = [
  { to: '/habitado', label: 'Dashboard', icon: LayoutDashboard, end: true, descricao: 'Obras, BMs, ligações e o que precisa de atenção', perfis: GESTAO },
  { to: '/habitado/campo', label: 'OS de campo', icon: ClipboardPen, descricao: 'Adequação por apartamento e visita sem execução', perfis: ['INSTALADOR', 'ENCARREGADO', 'SUPERVISOR', 'ADMIN'] },
  { to: '/habitado/avanco', label: 'Minhas obras', icon: HardHat, descricao: 'Lançar avanço em campo', perfis: ['ENCARREGADO', 'LIGACAO', 'ADMIN', 'SUPERVISOR'] },
  { to: '/habitado/obras', label: 'Obras', icon: Building2, descricao: 'Cronograma LNC 2026 e 2027', perfis: GESTAO },
  { to: '/habitado/apartamentos', label: 'Apartamentos', icon: DoorOpen, descricao: 'Mapa do prédio, histórico, relatório e teste do ramal', perfis: ['ADMIN', 'COORDENACAO', 'SUPERVISOR', 'ADMINISTRATIVO', 'ENCARREGADO'] },
  { to: '/habitado/etapas', label: 'Etapas', icon: ListChecks, descricao: 'Da nota de infra ao envio ao cliente', perfis: GESTAO },
  { to: '/habitado/medicao', label: 'Medição (BM)', icon: Receipt, descricao: 'Boletins de medição e prazos', perfis: ['ADMIN', 'COORDENACAO', 'SUPERVISOR'] },
  { to: '/habitado/ligacao', label: 'Ligação', icon: PlugZap, descricao: 'Programado × realizado e BP', perfis: ['ADMIN', 'COORDENACAO', 'SUPERVISOR', 'LIGACAO'] },
  { to: '/habitado/alertas', label: 'Alertas', icon: Bell, descricao: 'Etapas, BMs e lançamentos parados', perfis: GESTAO },
];

export const ADMIN_HAB: ItemNav[] = [
  { to: '/habitado/cadastro', label: 'Cadastro de apartamentos', icon: Building, descricao: 'Blocos, andares e unidades pelo checklist da Comgás', perfis: ['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'] },
  { to: '/habitado/importar', label: 'Importar cronograma e BMs', icon: Upload, descricao: 'CRONOGRAMA LNC e BMS PENDENTES', perfis: ['ADMIN'] },
  { to: '/habitado/vinculos', label: 'Vínculo de BMs', icon: Link2, descricao: 'BMs que não casaram com uma obra', perfis: ['ADMIN'] },
  { to: '/habitado/pendencias', label: 'A confirmar', icon: ClipboardList, descricao: 'Códigos e dados não interpretados', perfis: ['ADMIN', 'SUPERVISOR'] },
];

const VE_COM: PerfilHab[] = ['ADMIN', 'COORDENACAO', 'SUPERVISOR', 'ADMINISTRATIVO', 'ENCARREGADO', 'LIGACAO'];
export const MENU_COM: ItemNav[] = [
  { to: '/comercio', label: 'Obras', icon: Store, end: true, descricao: 'Comércios e escolas do Interior por Processo ID', perfis: VE_COM },
  { to: '/comercio/etapas', label: 'Etapas', icon: ListChecks, descricao: 'Do contrato à medição paga', perfis: VE_COM },
];
export const ADMIN_COM: ItemNav[] = [
  { to: '/comercio/importar', label: 'Importar Carteira', icon: Upload, descricao: 'Planilha Carteira Porto – Unigás', perfis: ['ADMIN'] },
  { to: '/comercio/codigos', label: 'Códigos da Comgás', icon: ArrowLeftRight, descricao: 'Tradução da situação para a etapa do portal', perfis: ['ADMIN'] },
  { to: '/comercio/pendencias', label: 'A confirmar', icon: ClipboardList, descricao: 'O que a importação não conseguiu interpretar', perfis: ['ADMIN', 'SUPERVISOR'] },
];

export const MENU_CAS: ItemNav[] = [
  { to: '/casas', label: 'Notas', icon: House, end: true, descricao: 'Ramal, Interna e Ligação: o que dá para medir, o que foi medido e pago' },
  { to: '/casas/lecoms', label: 'Lecoms', icon: FileCheck2, descricao: 'Andamento e valor de cada medição' },
];
export const ADMIN_CAS: ItemNav[] = [
  { to: '/casas/importar', label: 'Importar planilhas', icon: Upload, descricao: 'Programação, medição, SAP, GESC e controle de Lecom' },
  { to: '/casas/pendencias', label: 'A confirmar', icon: ClipboardList, descricao: 'IDs trocados, Lecoms que não batem e serviços repetidos' },
];

export const ADMIN: ItemNav[] = [
  { to: '/admin/importar', label: 'Importar dados', icon: Upload, descricao: 'Notas e custos (Excel, CSV ou colar)' },
  { to: '/admin/gasistas', label: 'Gasistas e contratos', icon: UsersRound, descricao: 'Contrato de cada gasista (INTERIOR ou VALE)' },
  { to: '/admin/precos', label: 'Preços Comgás', icon: BadgeDollarSign, descricao: 'Valor pago por tipo de serviço (receita)' },
  { to: '/admin/mops', label: 'Impacto do MOPS', icon: Gauge, descricao: 'Antes × depois: km, combustível, pedágio, horas extras' },
  { to: '/admin/placas', label: 'Placas e gasistas', icon: Car, descricao: 'Com quem estava cada carro, por período' },
  { to: '/admin/custos', label: 'Custos', icon: Wallet, descricao: 'Salário, combustível, pedágio e metas' },
  { to: '/admin/usuarios', label: 'Usuários', icon: Contact, descricao: 'Acessos, áreas e perfis' },
  { to: '/admin/municipios', label: 'Municípios', icon: MapPinned, descricao: 'Coordenadas do mapa' },
  { to: '/admin/configuracoes', label: 'Configurações', icon: SlidersHorizontal, descricao: 'Ciclo, metas e portal' },
];

export const USUARIOS_NAV = ADMIN.find((m) => m.to === '/admin/usuarios')!;

export const CONTA: ItemNav = { to: '/conta', label: 'Configurações da conta', icon: UserCog };

export function areaDaRota(pathname: string): Area {
  return pathname.startsWith('/habitado') ? 'HABITADO' : pathname.startsWith('/comercio') ? 'COMERCIO' : pathname.startsWith('/casas') ? 'CASAS' : 'PRODUTIVIDADE';
}

export function filtrarPerfil(itens: ItemNav[], perfil: PerfilHab | null) {
  return itens.filter((m) => !m.perfis || (perfil && m.perfis.includes(perfil)));
}

/** Página inicial do Habitado para cada perfil. */
export function inicioHabitado(perfil: PerfilHab | null) {
  return filtrarPerfil(MENU_HAB, perfil)[0]?.to ?? '/habitado';
}

/** Página inicial de cada área para o perfil da pessoa. */
export function inicioDaArea(a: Area, perfilHab: PerfilHab | null) {
  return a === 'HABITADO' ? inicioHabitado(perfilHab) : AREAS_INFO[a].inicio;
}

/** Trilha de navegação (breadcrumb) a partir da rota. */
export function trilha(pathname: string): { label: string; to?: string }[] {
  if (pathname === '/') return [{ label: 'Visão geral' }];
  const item = [...MENU, ...ADMIN, ...MENU_HAB, ...ADMIN_HAB, ...MENU_COM, ...ADMIN_COM, ...MENU_CAS, ...ADMIN_CAS, CONTA].find((m) => m.to === pathname);
  if (pathname.startsWith('/habitado') || pathname.startsWith('/comercio') || pathname.startsWith('/casas')) return [{ label: item?.label ?? '' }];
  if (pathname.startsWith('/admin')) return [{ label: 'Administração' }, { label: item?.label ?? '' }];
  return [{ label: item?.label ?? '' }];
}
