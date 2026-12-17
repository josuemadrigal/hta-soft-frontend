import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, enviar } from './client';
import type { EstadoJornada } from './tipos';

/** El calendario general: actividades de la fundación y las jornadas de HTA y CHP que el usuario puede ver. */

export type TipoActividad = 'GRUPO_AMERICANOS' | 'OPERATIVO_MEDICO' | 'REUNION' | 'CAPACITACION' | 'VISITA_DONANTES' | 'FERIADO' | 'OTRO';
export type ProgramaCalendario = 'HTA' | 'CHP';

export type Actividad = {
  id: number;
  titulo: string;
  tipo: TipoActividad;
  fecha: string;
  hasta: string | null;
  horaInicio: string | null;
  horaFin: string | null;
  lugar: string | null;
  communityId: number | null;
  community: { id: number; name: string } | null;
  programa: ProgramaCalendario | null;
  responsable: string | null;
  notas: string | null;
  creadaPor: string | null;
};

export type JornadaCalendario = {
  id: number;
  programa: ProgramaCalendario;
  fecha: string;
  estado: EstadoJornada;
  community: { id: number; name: string };
  responsable: { id: number; firstName: string; lastName: string } | null;
};

export type DatosActividad = {
  titulo: string;
  tipo: TipoActividad;
  fecha: string;
  hasta?: string | null;
  horaInicio?: string | null;
  horaFin?: string | null;
  lugar?: string | null;
  communityId?: number | null;
  programa?: ProgramaCalendario | null;
  responsable?: string | null;
  notas?: string | null;
};

export const TIPOS_ACTIVIDAD: Record<TipoActividad, { texto: string; color: string }> = {
  GRUPO_AMERICANOS: { texto: 'Grupo de americanos', color: '#7c3aed' },
  OPERATIVO_MEDICO: { texto: 'Operativo médico', color: '#dc2626' },
  REUNION: { texto: 'Reunión', color: '#0369a1' },
  CAPACITACION: { texto: 'Capacitación', color: '#0d9488' },
  VISITA_DONANTES: { texto: 'Visita de donantes', color: '#c2410c' },
  FERIADO: { texto: 'Feriado o día libre', color: '#6b665e' },
  OTRO: { texto: 'Otro', color: '#4d7c0f' },
};

export const calendario = (desde: string, hasta: string) =>
  api<{ actividades: Actividad[]; jornadas: JornadaCalendario[]; programas: ProgramaCalendario[] }>(`/calendario?desde=${desde}&hasta=${hasta}`);
export const crearActividad = (d: DatosActividad) => enviar<Actividad>('/calendario/actividades', 'POST', d);
export const editarActividad = (id: number, d: DatosActividad) => enviar<Actividad>(`/calendario/actividades/${id}`, 'PATCH', d);
export const eliminarActividad = (id: number) => enviar<unknown>(`/calendario/actividades/${id}`, 'DELETE');

export const useCalendario = (desde: string, hasta: string) =>
  useQuery({ queryKey: ['calendario', desde, hasta], queryFn: () => calendario(desde, hasta), placeholderData: keepPreviousData });
