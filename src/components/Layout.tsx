import {
  Activity,
  Baby,
  HeartPulse,
  Siren,
  FileBarChart,
  Map as IconoMapa,
  Target,
  ShieldCheck,
  CalendarDays,
  ClipboardList,
  ChartColumn,
  KeyRound,
  Gauge,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PackageCheck,
  Pill,
  Settings,
  Stethoscope,
  Tags,
  Tent,
  Users,
  UserRoundCog,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';
import { useConfirmar } from './confirmar';
import { useEstadoSincronizacion, usePendientes } from '../offline/cola';
import { useEnLinea } from '../offline/datos';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useSesion } from '../auth/sesion';
import { cn, nombreCompleto } from '../lib/formato';
import { Avatar } from './ui';
import { NOMBRE_PROGRAMA, type Programa } from '../auth/programas';

type Enlace = { a: string; texto: string; icono: typeof Users; permiso?: string };
/** Sin programa: común a todos (inventario, bateyes, usuarios…). */
type Seccion = { titulo: string; programa?: Programa; enlaces: Enlace[] };

const SECCIONES: Seccion[] = [
  {
    titulo: 'Atención',
    programa: 'HTA',
    enlaces: [
      { a: '/', texto: 'Panel', icono: LayoutDashboard, permiso: 'pacientes.ver' },
      { a: '/jornadas', texto: 'Jornadas', icono: CalendarDays, permiso: 'pacientes.ver' },
      { a: '/jornada', texto: 'Registro en jornada', icono: Tent, permiso: 'visitas.registrar' },
      { a: '/etiquetas', texto: 'Etiquetas', icono: Tags, permiso: 'pacientes.ver' },
      { a: '/entregas', texto: 'Entregas', icono: PackageCheck, permiso: 'entregas.registrar' },
      { a: '/pacientes', texto: 'Pacientes', icono: Users, permiso: 'pacientes.ver' },
      { a: '/visitas', texto: 'Visitas', icono: ClipboardList, permiso: 'pacientes.ver' },
    ],
  },
  {
    titulo: 'Información',
    programa: 'HTA',
    enlaces: [
      { a: '/reportes', texto: 'Reportes', icono: ChartColumn, permiso: 'reportes.ver' },
      { a: '/metas', texto: 'Metas', icono: Target, permiso: 'reportes.ver' },
      { a: '/mapa', texto: 'Mapa de bateyes', icono: IconoMapa, permiso: 'pacientes.ver' },
      { a: '/medicos', texto: 'Médicos', icono: Stethoscope, permiso: 'medicos.ver' },
      { a: '/revision', texto: 'Revisión de datos', icono: ShieldCheck, permiso: 'datos.revisar' },
      { a: '/clasificacion', texto: 'Clasificación PA', icono: Gauge, permiso: 'clasificacion.gestionar' },
    ],
  },
  {
    titulo: 'Niños',
    programa: 'CHP',
    enlaces: [
      { a: '/chp', texto: 'Niños', icono: Baby, permiso: 'chp.ver' },
      { a: '/chp/jornadas', texto: 'Jornadas', icono: Tent, permiso: 'chp.ver' },
      { a: '/chp/severos', texto: 'Casos severos', icono: Siren, permiso: 'chp.ver' },
      { a: '/chp/reporte', texto: 'Reporte', icono: FileBarChart, permiso: 'chp.reportes' },
    ],
  },
  {
    titulo: 'General',
    enlaces: [
      { a: '/medicamentos', texto: 'Inventario', icono: Pill, permiso: 'inventario.gestionar' },
      { a: '/auditoria', texto: 'Auditoría', icono: History, permiso: 'auditoria.ver' },
      { a: '/comunidades', texto: 'Bateyes', icono: MapPin },
      { a: '/usuarios', texto: 'Usuarios', icono: UserRoundCog, permiso: 'usuarios.gestionar' },
      { a: '/roles', texto: 'Roles y permisos', icono: KeyRound, permiso: 'roles.gestionar' },
      { a: '/configuracion', texto: 'Configuración', icono: Settings, permiso: 'configuracion.gestionar' },
    ],
  },
];

/** El programa que se ve en el menú: el de la página abierta o, en las comunes, el último elegido. */
const CLAVE_PROGRAMA = 'lac:programa';
const PERMISO_ENTRADA: Record<Programa, string> = { HTA: 'pacientes.ver', CHP: 'chp.ver' };
const INICIO: Record<Programa, string> = { HTA: '/', CHP: '/chp' };
const SUBTITULO: Record<Programa, { icono: typeof Users; texto: string }> = {
  HTA: { icono: HeartPulse, texto: 'Control de hipertensión' },
  CHP: { icono: Baby, texto: 'Salud infantil · CHP' },
};
const RUTAS_HTA = ['/', '/jornadas', '/jornada', '/etiquetas', '/entregas', '/pacientes', '/visitas', '/reportes', '/metas', '/mapa', '/medicos', '/revision', '/clasificacion'];

function useProgramaActivo() {
  const { tiene } = useSesion();
  const { pathname } = useLocation();
  const disponibles = (['HTA', 'CHP'] as Programa[]).filter((p) => tiene(PERMISO_ENTRADA[p]));
  const dePagina: Programa | null = pathname.startsWith('/chp') ? 'CHP' : RUTAS_HTA.some((r) => (r === '/' ? pathname === '/' : pathname.startsWith(r))) ? 'HTA' : null;
  let guardado: Programa | null = null;
  try {
    guardado = localStorage.getItem(CLAVE_PROGRAMA) as Programa | null;
  } catch {
    /* sin almacenamiento */
  }
  const activo = [dePagina, guardado, ...disponibles].find((p): p is Programa => !!p && disponibles.includes(p)) ?? null;
  // Al entrar a una página de un programa, ese queda como el elegido para las páginas comunes.
  useEffect(() => {
    if (!dePagina) return;
    try {
      localStorage.setItem(CLAVE_PROGRAMA, dePagina);
    } catch {
      /* sin almacenamiento */
    }
  }, [dePagina]);
  return { activo, disponibles };
}

function Navegacion({ alNavegar }: { alNavegar?: () => void }) {
  const { usuario, tiene, salir } = useSesion();
  const { activo, disponibles } = useProgramaActivo();
  const subtitulo = activo ? SUBTITULO[activo] : { icono: Activity, texto: 'Light a Candle' };
  const pendientes = usePendientes();
  const confirmar = useConfirmar();
  // Cerrar sesión borra lo descargado, pero no lo registrado sin internet (se envía al volver a entrar).
  const pedirSalir = async () => {
    if (
      pendientes.length &&
      !(await confirmar({
        titulo: 'Hay registros sin enviar',
        mensaje: `${pendientes.length} ${pendientes.length === 1 ? 'registro hecho' : 'registros hechos'} sin internet todavía no ${pendientes.length === 1 ? 'se ha enviado' : 'se han enviado'}. Quedan guardados en este dispositivo y se enviarán cuando alguien vuelva a entrar con conexión.`,
        confirmar: 'Cerrar sesión',
        peligro: false,
      }))
    )
      return;
    salir();
  };
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-5 pb-4">
        <img src="/logo.webp" alt="Light a Candle · Dominican Republic" className="w-full max-w-[200px]" />
        <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-tenue">
          <subtitulo.icono className="size-3.5" strokeWidth={2.5} /> {subtitulo.texto}
        </p>
        {disponibles.length > 1 && (
          <div className="mt-3 flex rounded-lg bg-black/5 p-0.5" role="tablist" aria-label="Programa">
            {disponibles.map((p) => (
              <Link
                key={p}
                to={INICIO[p]}
                role="tab"
                aria-selected={activo === p}
                onClick={() => {
                  try {
                    localStorage.setItem(CLAVE_PROGRAMA, p);
                  } catch {
                    /* sin almacenamiento */
                  }
                  alNavegar?.();
                }}
                className={cn(
                  'h-8 flex-1 truncate rounded-md px-2 text-center text-xs leading-8 whitespace-nowrap transition',
                  activo === p ? 'bg-superficie font-semibold text-tinta shadow-sm' : 'text-tenue hover:text-tinta',
                )}
              >
                {NOMBRE_PROGRAMA[p]}
              </Link>
            ))}
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
        {SECCIONES.filter((s) => !s.programa || s.programa === activo).map((s) => {
          const visibles = s.enlaces.filter((e) => !e.permiso || tiene(e.permiso));
          if (!visibles.length) return null;
          return (
            <div key={s.titulo}>
              <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-tenue/80 uppercase">{s.titulo}</p>
              <ul className="space-y-0.5">
                {visibles.map(({ a, texto, icono: Icono }) => (
                  <li key={a}>
                    <NavLink
                      to={a}
                      end={a === '/' || a === '/chp'}
                      onClick={alNavegar}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-marca-100 font-semibold text-tinta shadow-[inset_3px_0_0_var(--color-marca-500)]'
                            : 'text-tinta/70 hover:bg-black/[0.04] hover:text-tinta',
                        )
                      }
                    >
                      <Icono className="size-4" />
                      {texto}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      {usuario && (
        <div className="flex items-center gap-3 border-t border-borde px-4 py-4">
          <Link to="/cuenta" className="-m-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1.5 hover:bg-black/5" title="Mi cuenta">
            <span className="relative">
              <Avatar persona={usuario} foto={usuario.photoUrl} />
              {!usuario.emailVerificadoEn && <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-superficie bg-amber-500" title="Correo sin confirmar" />}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-medium">{nombreCompleto(usuario)}</span>
              <span className="block truncate text-xs text-tenue">{usuario.emailVerificadoEn ? usuario.role?.name : 'Confirma tu correo'}</span>
            </span>
          </Link>
          <button onClick={() => void pedirSalir()} className="rounded-md p-2 text-tenue hover:bg-black/5 hover:text-tinta" title="Cerrar sesión" aria-label="Cerrar sesión">
            <LogOut className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { pathname } = useLocation();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)] print:block">
      <aside className="sticky top-0 hidden h-dvh border-r border-borde bg-superficie lg:block print:hidden">
        <Navegacion />
      </aside>

      {/* Móvil: barra superior + cajón */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-borde bg-superficie/90 px-4 py-3 backdrop-blur lg:hidden print:hidden">
        <img src="/logo.webp" alt="Light a Candle · Dominican Republic" className="h-7 w-auto" />
        <button onClick={() => setMenuAbierto(true)} className="rounded-md p-1.5 hover:bg-black/5" aria-label="Abrir menú">
          <Menu className="size-5" />
        </button>
      </div>
      {menuAbierto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-tinta/40" onClick={() => setMenuAbierto(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-superficie shadow-xl">
            <button onClick={() => setMenuAbierto(false)} className="absolute top-4 right-3 rounded-md p-1.5 hover:bg-black/5" aria-label="Cerrar menú">
              <X className="size-4" />
            </button>
            <Navegacion alNavegar={() => setMenuAbierto(false)} />
          </aside>
        </div>
      )}

      <main key={pathname} className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-9 print:max-w-none print:p-0">
        <AvisoConexion />
        <Outlet />
      </main>
    </div>
  );
}

/** Barra de conexión: sin internet, o con registros esperando a enviarse. */
function AvisoConexion() {
  const enLinea = useEnLinea();
  const pendientes = usePendientes();
  const estado = useEstadoSincronizacion();
  const conError = pendientes.filter((p) => p.error).length;
  if (enLinea && !pendientes.length) return null;
  return (
    <Link
      to="/sincronizacion"
      className={cn(
        'mb-4 flex items-center gap-3 rounded-xl border px-4 py-2.5 text-sm print:hidden',
        !enLinea ? 'border-amber-300 bg-marca-50' : conError ? 'border-red-200 bg-red-50 text-red-800' : 'border-borde bg-superficie',
      )}
    >
      {enLinea ? <RefreshCw className={cn('size-4 shrink-0', estado.sincronizando && 'animate-spin')} /> : <CloudOff className="size-4 shrink-0" />}
      <span className="flex-1">
        {!enLinea ? <strong>Sin conexión.</strong> : estado.sincronizando ? 'Enviando lo registrado sin internet…' : null}{' '}
        {pendientes.length > 0
          ? `${pendientes.length} ${pendientes.length === 1 ? 'registro guardado' : 'registros guardados'} en este dispositivo${conError ? `, ${conError} con error` : ''}.`
          : 'Puedes seguir registrando en los bateyes descargados: se enviará solo al volver la señal.'}
      </span>
      <span className="text-xs font-medium underline">Ver</span>
    </Link>
  );
}
