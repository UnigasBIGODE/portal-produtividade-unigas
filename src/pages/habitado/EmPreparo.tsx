import { Link, useLocation } from 'react-router-dom';
import { Building2, Upload } from 'lucide-react';
import { useTitulo } from '@/hooks/queries';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_HAB, MENU_HAB } from '@/components/layout/navegacao';
import { Button, Card, EmptyState, PageHeader } from '@/components/ui';

/** Tela provisória do Habitado enquanto a carga inicial (cronograma + BMs) não é feita. */
export default function EmPreparo() {
  const loc = useLocation();
  const item = [...MENU_HAB, ...ADMIN_HAB].find((m) => m.to === loc.pathname);
  useTitulo(item?.label ?? 'Habitado');
  const { perfilHab } = useAuth();
  return (
    <>
      <PageHeader eyebrow="Habitado · Prédios" title={item?.label ?? 'Habitado'} subtitle={item?.descricao} />
      <Card>
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="Em preparação"
          description="Esta tela entra no ar com a carga inicial do cronograma (CRONOGRAMA LNC) e da planilha de BMs."
          action={
            perfilHab === 'ADMIN' && loc.pathname !== '/habitado/importar' ? (
              <Link to="/habitado/importar">
                <Button variant="brand"><Upload className="h-4 w-4" /> Importar cronograma e BMs</Button>
              </Link>
            ) : undefined
          }
        />
      </Card>
    </>
  );
}
