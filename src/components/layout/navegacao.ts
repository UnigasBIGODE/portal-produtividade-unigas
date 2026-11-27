import { BadgeDollarSign, Columns3, Contact, Flame, LayoutDashboard, MapPin, MapPinned, SlidersHorizontal, Upload, UserCog, Users, UsersRound, Wallet } from 'lucide-react';

export interface ItemNav { to: string; label: string; icon: typeof Users; end?: boolean; descricao?: string }

export const MENU: ItemNav[] = [
  { to: '/', label: 'Visão geral', icon: LayoutDashboard, end: true, descricao: 'KPIs, evolução, custos e eficiência' },
  { to: '/mapa', label: 'Mapa de calor', icon: Flame, descricao: 'Gasista › cidade › seguimento e mapa' },
  { to: '/gasistas', label: 'Gasistas', icon: Users, descricao: 'Ranking de produtividade e custos' },
  { to: '/comparativo', label: 'Contrato × período', icon: Columns3, descricao: 'INTERIOR e VALE por ciclo, mês, semana ou dia' },
  { to: '/municipios', label: 'Municípios e serviços', icon: MapPin, descricao: 'Cidades, seguimentos e tipos de serviço' },
];

export const ADMIN: ItemNav[] = [
  { to: '/admin/importar', label: 'Importar dados', icon: Upload, descricao: 'Notas e custos (Excel, CSV ou colar)' },
  { to: '/admin/gasistas', label: 'Gasistas e contratos', icon: UsersRound, descricao: 'Contrato de cada gasista (INTERIOR ou VALE)' },
  { to: '/admin/precos', label: 'Preços Comgás', icon: BadgeDollarSign, descricao: 'Valor pago por tipo de serviço (receita)' },
  { to: '/admin/custos', label: 'Custos', icon: Wallet, descricao: 'Salário, combustível, pedágio e metas' },
  { to: '/admin/usuarios', label: 'Usuários', icon: Contact, descricao: 'Acessos e contratos' },
  { to: '/admin/municipios', label: 'Municípios', icon: MapPinned, descricao: 'Coordenadas do mapa' },
  { to: '/admin/configuracoes', label: 'Configurações', icon: SlidersHorizontal, descricao: 'Ciclo, metas e portal' },
];

export const CONTA: ItemNav = { to: '/conta', label: 'Configurações da conta', icon: UserCog };

/** Trilha de navegação (breadcrumb) a partir da rota. */
export function trilha(pathname: string): { label: string; to?: string }[] {
  if (pathname === '/') return [{ label: 'Visão geral' }];
  const item = [...MENU, ...ADMIN, CONTA].find((m) => m.to === pathname);
  if (pathname.startsWith('/admin')) return [{ label: 'Administração' }, { label: item?.label ?? '' }];
  return [{ label: item?.label ?? '' }];
}
