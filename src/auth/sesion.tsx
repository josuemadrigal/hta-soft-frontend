import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { EVENTO_SESION_EXPIRADA, guardarSesion, leerSesion, type Sesion } from '../api/client';
import { iniciarSesion, obtenerYo, revisarSesion } from '../api/recursos';
import type { Usuario } from '../api/tipos';
import { useConfiguracion } from '../api/consultas';
import { toast } from 'sonner';
import { borrarDatosGuardados } from '../offline/datos';
import { sincronizar } from '../offline/cola';
import { permisoVale, PROGRAMAS, type Programa } from './programas';

type ContextoSesion = {
  usuario: Usuario | null;
  /** Lo que el rol del usuario le permite en sus programas; el backend aplica lo mismo con 403. */
  tiene: (...permisos: string[]) => boolean;
  /** Los programas en que trabaja (el Administrador, en todos). */
  programas: Programa[];
  entrar: (email: string, password: string) => Promise<void>;
  salir: () => void;
  /** Tras editar el propio perfil (foto, nombre) para que la barra lateral lo refleje. */
  actualizarUsuario: (u: Partial<Usuario>) => void;
  /** Tokens nuevos tras cambiar la contraseña (los anteriores dejan de valer). */
  reemplazarSesion: (s: Sesion) => void;
};

const Contexto = createContext<ContextoSesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(() => leerSesion()?.user ?? null);
  const cliente = useQueryClient();

  const salir = useCallback(() => {
    guardarSesion(null);
    setUsuario(null);
    // Datos de salud: lo guardado para usar sin internet se borra al salir (la cola de pendientes no).
    void borrarDatosGuardados(cliente);
  }, [cliente]);

  // Lo guardado puede estar viejo (otro admin le cambió el rol o lo desactivó).
  const hayUsuario = !!usuario;
  useEffect(() => {
    if (!hayUsuario) return;
    obtenerYo()
      .then((yo) => {
        const sesion = leerSesion();
        if (sesion) guardarSesion({ ...sesion, user: yo });
        setUsuario(yo);
      })
      .catch(() => {
        /* un 401 ya cierra la sesión desde el cliente */
      });
  }, [hayUsuario]);

  // Cierre por inactividad: con datos de salud no se deja una sesión abierta en una computadora
  // compartida. La última actividad se comparte entre pestañas y sobrevive a cerrar el navegador.
  const minutos = useConfiguracion(hayUsuario).data?.sesionMinutosInactividad ?? 30;
  useEffect(() => {
    if (!hayUsuario) return;
    const CLAVE = 'hta:ultima-actividad';
    const leer = () => {
      try {
        return Number(localStorage.getItem(CLAVE)) || Date.now();
      } catch {
        return Date.now();
      }
    };
    let ultimaEscritura = 0;
    const marcar = () => {
      const ahora = Date.now();
      if (ahora - ultimaEscritura < 15_000) return; // no escribir en cada movimiento
      ultimaEscritura = ahora;
      try {
        localStorage.setItem(CLAVE, String(ahora));
      } catch {
        /* sin almacenamiento: se usa solo el reloj de esta pestaña */
      }
    };
    const revisar = () => {
      // Sin internet no se cierra: no se podría volver a entrar y se perdería lo descargado para
      // la jornada. Si el tiempo se cumplió, se cierra en cuanto vuelva la conexión.
      if (!navigator.onLine) return;
      if (Date.now() - leer() > minutos * 60_000) {
        salir();
        toast.info(`Se cerró la sesión tras ${minutos} minutos sin actividad.`);
      }
    };
    // "En línea" (en Usuarios): mientras la persona usa la app, aunque no cambie de pantalla, se avisa al
    // servidor cada 2 minutos. Si deja la pestaña de lado o sin tocarla 5 minutos, deja de aparecer en línea.
    let ultimoAviso = Date.now();
    const avisarActividad = () => {
      const ahora = Date.now();
      if (!navigator.onLine || document.visibilityState !== 'visible' || ahora - leer() > 5 * 60_000 || ahora - ultimoAviso < 120_000) return;
      ultimoAviso = ahora;
      obtenerYo().catch(() => undefined);
    };
    revisar();
    // Sin conexión, revisar() no cierra: tampoco se cuenta como actividad haber abierto la app,
    // para que al volver la conexión se cierre si el tiempo ya se había cumplido.
    if (navigator.onLine) marcar();
    const eventos = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    for (const e of eventos) window.addEventListener(e, marcar, { passive: true });
    const reloj = window.setInterval(() => {
      revisar();
      avisarActividad();
    }, 30_000);
    window.addEventListener('online', revisar);
    return () => {
      window.removeEventListener('online', revisar);
      for (const e of eventos) window.removeEventListener(e, marcar);
      window.clearInterval(reloj);
    };
  }, [hayUsuario, minutos, salir]);

  // Si un administrador cierra sus sesiones (o la desactiva, o cambia la contraseña), se sale enseguida:
  // cada 20 segundos y al volver a la pestaña se pregunta si la sesión sigue vigente. Un 401 la cierra.
  useEffect(() => {
    if (!hayUsuario) return;
    const revisar = () => {
      if (navigator.onLine && document.visibilityState === 'visible') revisarSesion().catch(() => undefined);
    };
    const reloj = window.setInterval(revisar, 20_000);
    document.addEventListener('visibilitychange', revisar);
    window.addEventListener('focus', revisar);
    return () => {
      window.clearInterval(reloj);
      document.removeEventListener('visibilitychange', revisar);
      window.removeEventListener('focus', revisar);
    };
  }, [hayUsuario]);

  useEffect(() => {
    const alExpirar = () => {
      setUsuario(null);
      void borrarDatosGuardados(cliente);
      toast.info('Tu sesión se cerró. Vuelve a entrar con tu usuario y contraseña.');
    };
    window.addEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
    return () => window.removeEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
  }, [cliente]);

  const valor = useMemo<ContextoSesion>(
    () => ({
      usuario,
      // El Administrador lo tiene todo; una sesión guardada antes de los roles (role como texto) no tiene nada hasta refrescarse.
      tiene: (...permisos) =>
        typeof usuario?.role === 'object' &&
        (usuario.role.isSystem || permisos.every((p) => usuario.role.permissions?.includes(p) && permisoVale(p, usuario.programas))),
      programas: usuario?.role?.isSystem ? PROGRAMAS : (usuario?.programas ?? ['HTA']),
      async entrar(email, password) {
        const sesion = await iniciarSesion(email, password);
        if (!sesion.user.isActive) throw new Error('Este usuario está desactivado.');
        guardarSesion(sesion);
        // Lo que quedó guardado sin internet (o esperando sesión) se envía ya.
        void sincronizar();
        // Empieza a contar la inactividad desde ahora (no desde la sesión anterior).
        try {
          localStorage.setItem('hta:ultima-actividad', String(Date.now()));
        } catch {
          /* sin almacenamiento */
        }
        setUsuario(sesion.user);
      },
      salir,
      actualizarUsuario(cambios) {
        const sesion = leerSesion();
        if (sesion) guardarSesion({ ...sesion, user: { ...sesion.user, ...cambios } });
        setUsuario((u) => (u ? { ...u, ...cambios } : u));
      },
      reemplazarSesion(nueva) {
        guardarSesion(nueva);
        setUsuario(nueva.user);
      },
    }),
    [usuario, salir],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion() {
  const c = useContext(Contexto);
  if (!c) throw new Error('useSesion fuera de ProveedorSesion');
  return c;
}
