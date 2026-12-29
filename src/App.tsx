import { lazy, type ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { FiltrosProvider } from './context/FiltrosContext';
import { HabitadoProvider, useHab } from './context/HabitadoContext';
import { ComercioProvider, useCom } from './context/ComercioContext';
import { AppLayout } from './components/layout/AppLayout';
import { ADMIN_CAS, ADMIN_COM, ADMIN_HAB, MENU_CAS, MENU_COM, MENU_HAB, filtrarPerfil, inicioDaArea, inicioHabitado } from './components/layout/navegacao';
import type { Area } from './lib/types';
import { AberturaPortal, TelaCarregamento } from './components/CarregandoLogo';
import Login from './pages/Login';
import VisaoGeral from './pages/VisaoGeral';

const MapaCalor = lazy(() => import('./pages/MapaCalor'));
const Gasistas = lazy(() => import('./pages/Gasistas'));
const Comparativo = lazy(() => import('./pages/Comparativo'));
const Municipios = lazy(() => import('./pages/Municipios'));
const Conta = lazy(() => import('./pages/Conta'));
const Importar = lazy(() => import('./pages/admin/Importar'));
const Custos = lazy(() => import('./pages/admin/Custos'));
const Precos = lazy(() => import('./pages/admin/Precos'));
const Placas = lazy(() => import('./pages/admin/Placas'));
const ImpactoMops = lazy(() => import('./pages/admin/ImpactoMops'));
const GasistasContratos = lazy(() => import('./pages/admin/GasistasContratos'));
const Usuarios = lazy(() => import('./pages/admin/Usuarios'));
const MunicipiosAdmin = lazy(() => import('./pages/admin/MunicipiosAdmin'));
const Configuracoes = lazy(() => import('./pages/admin/Configuracoes'));
const PAGINAS_HAB: Record<string, ReturnType<typeof lazy>> = {
  '/habitado': lazy(() => import('./pages/habitado/Dashboard')),
  '/habitado/avanco': lazy(() => import('./pages/habitado/MinhasObras')),
  '/habitado/obras': lazy(() => import('./pages/habitado/Obras')),
  '/habitado/etapas': lazy(() => import('./pages/habitado/Etapas')),
  '/habitado/medicao': lazy(() => import('./pages/habitado/Medicao')),
  '/habitado/ligacao': lazy(() => import('./pages/habitado/Ligacao')),
  '/habitado/alertas': lazy(() => import('./pages/habitado/Alertas')),
  '/habitado/importar': lazy(() => import('./pages/habitado/Importar')),
  '/habitado/vinculos': lazy(() => import('./pages/habitado/Vinculos')),
  '/habitado/pendencias': lazy(() => import('./pages/habitado/Pendencias')),
  '/habitado/campo': lazy(() => import('./pages/habitado/Campo')),
  '/habitado/apartamentos': lazy(() => import('./pages/habitado/Apartamentos')),
  '/habitado/cadastro': lazy(() => import('./pages/habitado/Cadastro')),
};

const PAGINAS_COM: Record<string, ReturnType<typeof lazy>> = {
  '/comercio': lazy(() => import('./pages/comercio/Obras')),
  '/comercio/etapas': lazy(() => import('./pages/comercio/Etapas')),
  '/comercio/importar': lazy(() => import('./pages/comercio/Importar')),
  '/comercio/codigos': lazy(() => import('./pages/comercio/Codigos')),
  '/comercio/pendencias': lazy(() => import('./pages/comercio/Pendencias')),
};

const PAGINAS_CAS: Record<string, ReturnType<typeof lazy>> = {
  '/casas': lazy(() => import('./pages/casas/Notas')),
  '/casas/lecoms': lazy(() => import('./pages/casas/Lecoms')),
  '/casas/importar': lazy(() => import('./pages/casas/Importar')),
  '/casas/pendencias': lazy(() => import('./pages/casas/Pendencias')),
};

function RequireAuth({ children }: { children: ReactNode }) {
  const { usuario, carregando } = useAuth();
  const loc = useLocation();
  if (carregando) return <TelaCarregamento />;
  if (!usuario) return <Navigate to="/login" replace state={{ de: loc.pathname + loc.search }} />;
  return (
    <FiltrosProvider>
      <HabitadoProvider>
        <ComercioProvider>{children}</ComercioProvider>
      </HabitadoProvider>
    </FiltrosProvider>
  );
}

/** Só deixa entrar quem tem a área; senão leva para a área da pessoa. */
function RequireArea({ area }: { area: Area }) {
  const { temArea, areas } = useAuth();
  const { perfil: perfilHab } = useHab();
  if (temArea(area)) return <Outlet />;
  return <Navigate to={areas.length ? inicioDaArea(areas[0], perfilHab) : '/conta'} replace />;
}

/** Tela inicial: Visão geral para quem tem Produtividade; senão a primeira tela do Habitado. */
function Inicio() {
  const { temArea, areas } = useAuth();
  const { perfil: perfilHab } = useHab();
  return temArea('PRODUTIVIDADE') ? <VisaoGeral /> : <Navigate to={areas.length ? inicioDaArea(areas[0], perfilHab) : '/conta'} replace />;
}

/** Tela do Habitado liberada só para os perfis do item de menu. */
function RotaHab({ to, children }: { to: string; children: ReactNode }) {
  const { perfil: perfilHab } = useHab();
  const ok = filtrarPerfil([...MENU_HAB, ...ADMIN_HAB], perfilHab).some((m) => m.to === to);
  return ok ? <>{children}</> : <Navigate to={inicioHabitado(perfilHab)} replace />;
}

/** Tela do Comércio liberada só para os perfis do item de menu. */
function RotaCom({ to, children }: { to: string; children: ReactNode }) {
  const { perfil } = useCom();
  const ok = filtrarPerfil([...MENU_COM, ...ADMIN_COM], perfil).some((m) => m.to === to);
  return ok ? <>{children}</> : <Navigate to={to === '/comercio' ? '/conta' : '/comercio'} replace />;
}

function RequireAdmin() {
  const { isAdmin, isSuper } = useAuth();
  const usuarios = useLocation().pathname.startsWith('/admin/usuarios');
  return (usuarios ? isSuper : isAdmin) ? <Outlet /> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <>
      <AberturaPortal />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Inicio />} />
          <Route element={<RequireArea area="PRODUTIVIDADE" />}>
            <Route path="mapa" element={<MapaCalor />} />
            <Route path="gasistas" element={<Gasistas />} />
            <Route path="comparativo" element={<Comparativo />} />
            <Route path="municipios" element={<Municipios />} />
          </Route>
          <Route path="habitado" element={<RequireArea area="HABITADO" />}>
            {[...MENU_HAB, ...ADMIN_HAB].map((m) => {
              const Pagina = PAGINAS_HAB[m.to];
              return <Route key={m.to} {...(m.to === '/habitado' ? { index: true } : { path: m.to.slice('/habitado/'.length) })} element={<RotaHab to={m.to}><Pagina /></RotaHab>} />;
            })}
          </Route>
          <Route path="comercio" element={<RequireArea area="COMERCIO" />}>
            {[...MENU_COM, ...ADMIN_COM].map((m) => {
              const Pagina = PAGINAS_COM[m.to];
              return <Route key={m.to} {...(m.to === '/comercio' ? { index: true } : { path: m.to.slice('/comercio/'.length) })} element={<RotaCom to={m.to}><Pagina /></RotaCom>} />;
            })}
          </Route>
          <Route path="casas" element={<RequireArea area="CASAS" />}>
            {[...MENU_CAS, ...ADMIN_CAS].map((m) => {
              const Pagina = PAGINAS_CAS[m.to];
              return <Route key={m.to} {...(m.to === '/casas' ? { index: true } : { path: m.to.slice('/casas/'.length) })} element={<Pagina />} />;
            })}
          </Route>
          <Route path="conta" element={<Conta />} />
          <Route path="admin" element={<RequireAdmin />}>
            <Route index element={<Navigate to="importar" replace />} />
            <Route path="importar" element={<Importar />} />
            <Route path="custos" element={<Custos />} />
            <Route path="precos" element={<Precos />} />
            <Route path="placas" element={<Placas />} />
            <Route path="mops" element={<ImpactoMops />} />
            <Route path="gasistas" element={<GasistasContratos />} />
            <Route path="usuarios" element={<Usuarios />} />
            <Route path="municipios" element={<MunicipiosAdmin />} />
            <Route path="configuracoes" element={<Configuracoes />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
