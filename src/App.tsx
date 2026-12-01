import { lazy, type ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { FiltrosProvider } from './context/FiltrosContext';
import { AppLayout } from './components/layout/AppLayout';
import { ADMIN_HAB, MENU_HAB, filtrarPerfil, inicioHabitado } from './components/layout/navegacao';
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
const GasistasContratos = lazy(() => import('./pages/admin/GasistasContratos'));
const Usuarios = lazy(() => import('./pages/admin/Usuarios'));
const MunicipiosAdmin = lazy(() => import('./pages/admin/MunicipiosAdmin'));
const Configuracoes = lazy(() => import('./pages/admin/Configuracoes'));
const EmPreparo = lazy(() => import('./pages/habitado/EmPreparo'));

function RequireAuth({ children }: { children: ReactNode }) {
  const { usuario, carregando } = useAuth();
  const loc = useLocation();
  if (carregando) return <TelaCarregamento />;
  if (!usuario) return <Navigate to="/login" replace state={{ de: loc.pathname + loc.search }} />;
  return <FiltrosProvider>{children}</FiltrosProvider>;
}

/** Só deixa entrar quem tem a área; senão leva para a área da pessoa. */
function RequireArea({ area }: { area: Area }) {
  const { temArea, perfilHab } = useAuth();
  if (temArea(area)) return <Outlet />;
  return <Navigate to={temArea('PRODUTIVIDADE') ? '/' : inicioHabitado(perfilHab)} replace />;
}

/** Tela inicial: Visão geral para quem tem Produtividade; senão a primeira tela do Habitado. */
function Inicio() {
  const { temArea, perfilHab } = useAuth();
  return temArea('PRODUTIVIDADE') ? <VisaoGeral /> : <Navigate to={inicioHabitado(perfilHab)} replace />;
}

/** Tela do Habitado liberada só para os perfis do item de menu. */
function RotaHab({ to, children }: { to: string; children: ReactNode }) {
  const { perfilHab } = useAuth();
  const ok = filtrarPerfil([...MENU_HAB, ...ADMIN_HAB], perfilHab).some((m) => m.to === to);
  return ok ? <>{children}</> : <Navigate to={inicioHabitado(perfilHab)} replace />;
}

function RequireAdmin() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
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
            {[...MENU_HAB, ...ADMIN_HAB].map((m) => (
              <Route key={m.to} {...(m.to === '/habitado' ? { index: true } : { path: m.to.slice('/habitado/'.length) })} element={<RotaHab to={m.to}><EmPreparo /></RotaHab>} />
            ))}
          </Route>
          <Route path="conta" element={<Conta />} />
          <Route path="admin" element={<RequireAdmin />}>
            <Route index element={<Navigate to="importar" replace />} />
            <Route path="importar" element={<Importar />} />
            <Route path="custos" element={<Custos />} />
            <Route path="precos" element={<Precos />} />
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
