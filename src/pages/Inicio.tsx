import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { NOMBRE_PROGRAMA } from '../auth/programas';
import { useSesion } from '../auth/sesion';
import { Vacio } from '../components/ui';

/**
 * La portada según los programas del usuario: el panel de hipertensión si trabaja en HTA; si solo
 * trabaja en CHP, la lista de niños. Si no puede entrar a ninguno, dice por qué (sin programa, o su rol
 * no tiene permisos en sus programas): lo arregla el administrador.
 */
export function Inicio({ panel }: { panel: ReactNode }) {
  const { tiene, programas, usuario } = useSesion();
  if (tiene('pacientes.ver')) return panel;
  if (tiene('chp.ver')) return <Navigate to="/chp" replace />;
  const lista = programas.map((p) => NOMBRE_PROGRAMA[p]).join(' y ');
  return (
    <Vacio titulo="Bienvenido">
      {programas.length === 0
        ? 'Tu usuario todavía no tiene ningún programa asignado.'
        : `Trabajas en ${lista}, pero tu rol (${usuario?.role?.name ?? '—'}) no tiene permiso para ver ${programas.length === 1 ? 'ese programa' : 'esos programas'}.`}{' '}
      Pídele al administrador que lo ajuste en Usuarios o en Roles.
    </Vacio>
  );
}
