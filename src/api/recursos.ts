import { api, descargar, descargarConDatos, enviar, type Sesion } from './client';
import type {
  AnaliticaPaciente,
  MotivoExtraordinaria,
  MotivoRetiro,
  Comunidad,
  ConfigPA,
  EstadisticasAvanzadas,
  EstadisticasPanel,
  EstadisticasRonda,
  TendenciaPanel,
  FiltroReporte,
  GrupoPermisos,
  Medicamento,
  Lote,
  MovimientoInventario,
  AlertasInventario,
  OrigenLote,
  Jornada,
  DetalleJornada,
  SugerenciaJornada,
  Paciente,
  MotivoInasistencia,
  MiPanel,
  FiltrosAuditoria,
  Genero,
  CategoriaPA,
  MotivoBaja,
  MetasAnio,
  ClaveIndicador,
  ReporteDonantes,
  IndicadorBatey,
  TipoCaso,
  RevisionCasos,
  RevisionPaciente,
  PacienteAltoRiesgo,
  PacienteJornada,
  Paginado,
  PuntoTension,
  Receta,
  RegistroAuditoria,
  ResumenReporte,
  Planilla,
  ListaMedicos,
  DetalleMedico,
  ComparacionMedicos,
  Rol,
  Usuario,
  DestinatarioResumen,
  ResultadoCorreo,
  Entrega,
  EntregasDelPaciente,
  MotivoReposicion,
  PacienteConPendientes,
  PendienteAlGuardar,
  RecibioEntrega,
  Parentesco,
  MotivoDevolucion,
  DestinoDevolucion,
  PreparacionJornada,
  ReporteEntregas,
  Visita,
  VisitaReciente,
} from './tipos';

export function query(params: Record<string, string | number | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
}

/* Autenticación */
export const iniciarSesion = (email: string, password: string) =>
  enviar<Sesion>('/auth/login', 'POST', { email, password });
export const obtenerYo = () => api<Usuario>('/auth/me');
/** ¿Sigue vigente la sesión? (401 si la cerraron: el cliente sale solo). */
export const revisarSesion = () => api<{ ok: boolean }>('/auth/sesion');
/** Devuelve tokens nuevos: las demás sesiones de la cuenta se cierran. */
export const cambiarContrasena = (actual: string, nueva: string) => enviar<Sesion>('/auth/contrasena', 'PATCH', { actual, nueva });
export const pedirConfirmacionCorreo = () => enviar<ResultadoCorreo>('/auth/correo/confirmacion', 'POST');
export const confirmarCorreo = (token: string) => enviar<{ email: string }>('/auth/correo/confirmar', 'POST', { token });
export const olvideContrasena = (email: string) => enviar<{ ok: true }>('/auth/contrasena/olvido', 'POST', { email });
export const restablecerContrasena = (token: string, nueva: string) => enviar<{ email: string }>('/auth/contrasena/restablecer', 'POST', { token, nueva });
export const cerrarSesionesUsuario = (userId: number) => enviar<Usuario>(`/users/${userId}/cerrar-sesiones`, 'POST');
export const desbloquearUsuario = (userId: number) => enviar<Usuario>(`/users/${userId}/desbloquear`, 'POST');
export const reenviarConfirmacion = (userId: number) => enviar<ResultadoCorreo>(`/users/${userId}/confirmacion-correo`, 'POST');

/* Pacientes */
export type FiltroPacientes = {
  page: number;
  limit?: number;
  search?: string;
  communityId?: number;
  gender?: string;
  status?: string;
  /** id del rango de PA de la última visita, o "ninguna" */
  clasificacion?: string;
  situacion?: 'seguimiento' | 'visto' | 'le-toca' | 'sin-venir' | 'sin-venir-ano' | 'sin-visitas';
  ageMin?: number;
  ageMax?: number;
  orden?: 'nombre' | 'codigo' | 'ultima-visita' | 'ausencia' | 'presion' | 'visitas';
  /** Último médico que lo atendió (con fechas: quien lo atendió en ese rango) */
  medico?: number;
  /** Con al menos una visita entre estas fechas (YYYY-MM-DD) */
  visitaDesde?: string;
  visitaHasta?: string;
};
export type DatosPaciente = Omit<
  Paciente,
  'id' | 'patientCode' | 'photoUrl' | 'registrationDate' | 'community' | 'clinicalVisits' | 'nationalId' | 'phoneNumber' | 'address'
> & { nationalId?: string; phoneNumber?: string; address?: string };

export const listarPacientes = (f: FiltroPacientes) =>
  api<Paginado<Paciente>>(`/patients${query({ limit: 15, ...f })}`);
/** Pacientes que podrían ser la misma persona (antes de registrar uno nuevo). */
export type PacienteParecido = Pick<Paciente, 'id' | 'patientCode' | 'firstName' | 'lastName' | 'birthDate' | 'birthDateIsEstimated' | 'status' | 'lastVisitDate' | 'address' | 'communityId'> & { community: { name: string } };
export const pacientesParecidos = (d: { nombre: string; apellido: string; batey?: number; nacimiento?: string }) => api<PacienteParecido[]>(`/patients/parecidos${query(d)}`);
/** Lo que se entrega por mes de cada medicamento (últimos 12 meses, o los que haya). */
/** desde: el inicio de lo que se promedia (hace 12 meses, o la primera visita). */
export type ConsumoMedicamentos = { meses: number; desde?: string; medicamentos: { medicationId: number; entregadas: number; porMes: number }[] };
export const consumoMedicamentos = () => api<ConsumoMedicamentos>('/medication/consumo');
export const obtenerPaciente = (id: number) => api<Paciente | null>(`/patients/${id}`);
export const tensionPaciente = (id: number) => api<PuntoTension[]>(`/patients/${id}/timeline`);
export const analiticaPaciente = (id: number) => api<AnaliticaPaciente>(`/patients/${id}/analytics`);
export const crearPaciente = (d: DatosPaciente) => enviar<Paciente>('/patients', 'POST', d);
export const editarPaciente = (id: number, d: Partial<DatosPaciente>) =>
  enviar<Paciente>(`/patients/${id}`, 'PATCH', d);
export const subirFotoPaciente = (id: number, archivo: File) => {
  const fd = new FormData();
  fd.append('file', archivo);
  return enviar<Paciente>(`/patients/${id}/photo`, 'POST', fd);
};
export const quitarFotoPaciente = (id: number) => enviar<Paciente>(`/patients/${id}/photo`, 'DELETE');
export const ultimosMedicos = (communityId?: number) =>
  // activo: es un usuario activo de la app (los demás se juntan como "Otros").
  api<{ id: number; nombre: string; pacientes: number; activo?: boolean }[]>(`/patients/medicos${query({ communityId })}`);
export const pacientesJornada = (comunidad: number) => api<PacienteJornada[]>(`/patients/jornada/${comunidad}`);

/* Visitas y recetas */
export type DatosReceta = Pick<
  Receta,
  'visitId' | 'medicationId' | 'dailyDose' | 'daysUntilNextVisit' | 'bufferDays' | 'patientSupplyRemaining'
>;
export type DatosVisita = {
  /** Id generado en el dispositivo: evita duplicados al reenviar (modo sin internet). */
  clienteId?: string;
  patientId: number;
  doctorId: number;
  visitDate: string;
  visitType: Visita['visitType'];
  isHomeVisit?: boolean;
  extraordinaria?: boolean;
  motivoExtraordinaria?: MotivoExtraordinaria;
  /** Medicamentos que se le quitan en esta visita. */
  retiros?: { medicationId: number; motivo: MotivoRetiro; detalle?: string }[];
  /** Opcionales en la visita a domicilio o extraordinaria. */
  weightKg?: number;
  heightM?: number;
  systolicManual?: number;
  diastolicManual?: number;
  systolicAuto?: number;
  diastolicAuto?: number;
  heartRate?: number;
  oxygenSaturation?: number;
  temperature?: number;
  reason?: string;
  notes?: string;
  prescriptionText?: string;
  nextVisitDate?: string;
  prescriptions?: Omit<DatosReceta, 'visitId'>[];
  /** Entregar los medicamentos al guardar (si no, quedan para la mesa de farmacia). */
  entregar?: boolean;
};
export type FiltroVisitas = {
  page: number;
  limit?: number;
  search?: string;
  communityId?: number;
  from?: string;
  to?: string;
  doctorId?: number;
  bpClassificationId?: number;
  visitType?: string;
};
export type Atendio = { id: number; firstName: string; lastName: string };

export const listarVisitas = (f: FiltroVisitas) => api<Paginado<Visita>>(`/visits${query({ limit: 25, ...f })}`);
export const listarQuienesAtienden = () => api<Atendio[]>('/visits/doctors');
export const crearVisita = (d: DatosVisita) => enviar<Visita & { entregada?: boolean; pendientes?: PendienteAlGuardar[] }>('/visits', 'POST', d);
export const obtenerVisita = (id: number) => api<(Visita & { patient: Paciente }) | null>(`/visits/${id}`);
/** null borra el valor (p. ej. quitar una toma automática mal anotada). */
export type RecetaEdicion = { id?: number; medicationId: number; dailyDose: number; bufferDays: number; patientSupplyRemaining: number; entregadas: number };
export type CambiosVisita = { [K in keyof Omit<DatosVisita, 'patientId' | 'prescriptions'>]?: DatosVisita[K] | null } & { recetas?: RecetaEdicion[] };
export const editarVisita = (id: number, d: CambiosVisita) => enviar<Visita>(`/visits/${id}`, 'PATCH', d);
/** Retirar medicamentos directo en la ficha, sin registrar una consulta. */
export const retirarTratamiento = (patientId: number, d: { medicamentos: number[]; motivo: MotivoRetiro; detalle?: string; fecha?: string }) =>
  enviar<{ retirados: number }>(`/patients/${patientId}/retiros`, 'POST', d);
/** Deshacer un retiro: el medicamento vuelve a su tratamiento. */
export const deshacerRetiro = (id: number) => enviar<{ ok: boolean }>(`/retiros/${id}`, 'DELETE');
export const borrarVisita = (id: number) => enviar<{ id: number; inventarioDevuelto: boolean }>(`/visits/${id}`, 'DELETE');

/* Configuración general */
export type Configuracion = {
  visitasHorasEdicion: number;
  alertaSubidaSistolica: number;
  alertaSubidaDiastolica: number;
  alertaCumplimientoMinimo: number;
  alertaVisitasCumplimiento: number;
  alertaVisitasSinControl: number;
  sesionMinutosInactividad: number;
  /** 1 = entregar al guardar la visita; 0 = dejar para la mesa de farmacia. */
  entregaInmediata: number;
  /** Reposición sin consulta: hasta estos meses desde la última visita. */
  reposicionMesesMaximo: number;
  /** 1 = aviso diario por correo de lotes vencidos, por vencer o bajo el mínimo. */
  avisoInventarioCorreo?: number;
  /** Visitas que se puede perder un paciente y seguir contándose como regular (una cada 3 meses). */
  visitasSinVenirRegular?: number;
  /** Esperados por jornada: las últimas N jornadas del batey… */
  jornadasParaEsperados?: number;
  /** …y el promedio de las que tuvieron más pacientes (media alta). */
  mejoresParaEsperados?: number;
};
export const leerConfiguracion = () => api<Configuracion>('/settings');
export const guardarConfiguracion = (d: Partial<Configuracion>) => enviar<Configuracion>('/settings', 'PATCH', d);

/* Catálogos */
export type DatosComunidad = Omit<Comunidad, 'id' | 'sequenceCounter'> & { sequenceCounter?: number };
export const listarComunidades = () => api<Comunidad[]>('/communities');
export const obtenerComunidad = (id: number) => api<Comunidad | null>(`/communities/${id}`);
export const crearComunidad = (d: DatosComunidad) => enviar<Comunidad>('/communities', 'POST', d);
export const editarComunidad = (id: number, d: Partial<DatosComunidad>) => enviar<Comunidad>(`/communities/${id}`, 'PATCH', d);
export type UsoComunidad = {
  pacientes: number;
  ninos: number;
  jornadas: number;
  inasistencias: number;
  inasistenciasChp: number;
  metas: number;
  diasHistoricos: number;
  actividades: number;
  total: number;
};
export const usoComunidad = (id: number) => api<UsoComunidad>(`/communities/${id}/uso`);
export const eliminarComunidad = (id: number, destinoId?: number) =>
  enviar<{ eliminado: string; destino: string | null; movidos: UsoComunidad }>(`/communities/${id}/eliminar`, 'POST', { destinoId });

export const listarMedicamentos = () => api<Medicamento[]>('/medication');
export const obtenerMedicamento = (id: number) => api<(Medicamento & { lotes: Lote[] }) | null>(`/medication/${id}`);
export type DatosMedicamento = Pick<Medicamento, 'name' | 'concentration' | 'stockMinimo' | 'activo' | 'programas' | 'usoChp'>;
export const crearMedicamento = (d: DatosMedicamento) => enviar<Medicamento>('/medication', 'POST', d);
export const editarMedicamento = (id: number, d: Partial<DatosMedicamento>) => enviar<Medicamento>(`/medication/${id}`, 'PATCH', d);
export const alertasInventario = () => api<AlertasInventario>('/medication/alertas');
/** Con lote: solo sus movimientos, y meta.suma trae lo que suman. */
export const movimientosMedicamento = (id: number, page: number, lote?: number) =>
  api<Paginado<MovimientoInventario> & { meta: { suma?: number } }>(`/medication/${id}/movimientos?page=${page}${lote ? `&lote=${lote}` : ''}`);
export type DatosEntrada = { cantidad: number; origen: OrigenLote; numero?: string; vencimiento?: string; procedencia?: string; nota?: string; fechaEntrada?: string };
export const registrarEntrada = (medId: number, d: DatosEntrada) => enviar<Lote>(`/medication/${medId}/entradas`, 'POST', d);
export type DatosAjuste = { loteId: number; cantidad: number; tipo: 'AJUSTE' | 'VENCIDO'; motivo: string };
export const registrarAjuste = (medId: number, d: DatosAjuste) => enviar<MovimientoInventario>(`/medication/${medId}/ajustes`, 'POST', d);

/* Jornadas */
export type DatosJornada = { communityId: number; fecha: string; responsableId?: number | null; notas?: string };
export const listarJornadas = (f: { desde?: string; hasta?: string; communityId?: number; estado?: string }) => api<Jornada[]>(`/jornadas${query(f)}`);
export const sugerenciasJornadas = () => api<SugerenciaJornada[]>('/jornadas/sugerencias');
export const responsablesJornada = () => api<{ id: number; firstName: string; lastName: string }[]>('/jornadas/responsables');
export const detalleJornada = (id: number) => api<DetalleJornada>(`/jornadas/${id}`);
export const crearJornada = (d: DatosJornada) => enviar<Jornada>('/jornadas', 'POST', d);
export const editarJornada = (id: number, d: Partial<DatosJornada>) => enviar<Jornada>(`/jornadas/${id}`, 'PATCH', d);
export const cancelarJornada = (id: number) => enviar<Jornada>(`/jornadas/${id}/cancelar`, 'POST');
export const cerrarJornada = (id: number) => enviar<Jornada>(`/jornadas/${id}/cerrar`, 'POST');
/**
 * Cuántos se esperan: media alta de las últimas jornadas de cada batey (promedio de las `mejores`, las de más
 * pacientes; cuántas se mira y cuántas se promedian, en Configuración). media = promedio simple.
 */
export type AsistenciaJornadas = { communityId: number; promedio: number; media?: number; mejores?: number; jornadas: { fecha: string; pacientes: number }[] }[];
export const asistenciaJornadas = () => api<AsistenciaJornadas>('/jornadas/asistencia');
export const destinatariosResumen = () => api<{ correoConfigurado: boolean; usuarios: DestinatarioResumen[] }>('/jornadas/destinatarios');
export type DatosResumen = { destinatarios: number[]; nombres: boolean; nota?: string };
export const enviarResumenJornada = (id: number, d: DatosResumen) => enviar<ResultadoCorreo>(`/jornadas/${id}/enviar-resumen`, 'POST', d);
export const borrarMedicamento = (id: number) => enviar<Medicamento>(`/medication/${id}`, 'DELETE');

export const listarConfigPA = () => api<ConfigPA[]>('/blood-pressure-config');
export const obtenerConfigPA = (id: number) => api<ConfigPA | null>(`/blood-pressure-config/${id}`);
export const crearConfigPA = (d: Omit<ConfigPA, 'id'>) => enviar<ConfigPA>('/blood-pressure-config', 'POST', d);
export const editarConfigPA = (id: number, d: Partial<Omit<ConfigPA, 'id'>>) =>
  enviar<ConfigPA>(`/blood-pressure-config/${id}`, 'PATCH', d);
export const borrarConfigPA = (id: number) => enviar<ConfigPA>(`/blood-pressure-config/${id}`, 'DELETE');

/* Usuarios y roles */
export type DatosUsuario = Pick<Usuario, 'email' | 'firstName' | 'lastName' | 'isActive' | 'programas'> & { roleId: number; password?: string; usuario?: string };
export const listarUsuarios = () => api<Paginado<Usuario>>('/users?limit=200');
export const obtenerUsuario = (id: number) => api<Usuario | null>(`/users/${id}`);
export const crearUsuario = (d: DatosUsuario) => enviar<Usuario>('/users', 'POST', d);
export const editarUsuario = (id: number, d: Partial<DatosUsuario>) => enviar<Usuario>(`/users/${id}`, 'PATCH', d);
export const borrarUsuario = (id: number) =>
  enviar<Usuario & { visitasReasignadas: number; reasignadasA: { id: number; firstName: string; lastName: string } }>(`/users/${id}`, 'DELETE');
export const subirFotoUsuario = (id: number, archivo: File) => {
  const fd = new FormData();
  fd.append('file', archivo);
  return enviar<Usuario>(`/users/${id}/photo`, 'POST', fd);
};

export type DatosRol = Pick<Rol, 'name' | 'permissions'> & { description?: string };
export const listarRoles = () => api<Rol[]>('/roles');
export const obtenerRol = (id: number) => api<Rol>(`/roles/${id}`);
export const catalogoPermisos = () => api<GrupoPermisos[]>('/roles/permisos');
export const crearRol = (d: DatosRol) => enviar<Rol>('/roles', 'POST', d);
export const editarRol = (id: number, d: Partial<DatosRol>) => enviar<Rol>(`/roles/${id}`, 'PATCH', d);
export const borrarRol = (id: number) => enviar<Rol>(`/roles/${id}`, 'DELETE');

/* Estadísticas, reportes y auditoría */
export const estadisticasPanel = (batey?: number) => api<EstadisticasPanel>(`/stats${batey ? `?batey=${batey}` : ''}`);
export const miPanel = (p?: { desde: string; hasta: string }) => api<MiPanel>(`/stats/mio${p ? query(p) : ''}`);
export const estadisticasAvanzadas = () => api<EstadisticasAvanzadas>('/stats/advanced');
export const tendenciaPanel = (batey?: number) => api<TendenciaPanel>(`/stats/trend${batey ? `?batey=${batey}` : ''}`);
export const estadisticasRonda = (batey?: number) => api<EstadisticasRonda>(`/stats/round${batey ? `?batey=${batey}` : ''}`);
export const pacientesAltoRiesgo = () => api<PacienteAltoRiesgo[]>('/stats/high-risk');
export const visitasRecientes = () => api<VisitaReciente[]>('/stats/recent-visits');
export const resumenReporte = (f: FiltroReporte) => api<ResumenReporte>(`/reports/summary${query(f)}`);
export const planillaJornada = (f: { from: string; to: string }) => api<Planilla>(`/reports/planilla${query(f)}`);
/** Los pacientes detrás de una cifra de la planilla o de la ronda. */
export type PacienteDeCifra = {
  id: number;
  patientCode: string;
  firstName: string;
  lastName: string;
  gender: Genero;
  birthDate: string;
  birthDateIsEstimated: boolean;
  community: { id: number; name: string };
  visita: string | null;
  atendio: string | null;
  tratamiento: { medicamento: string; dosis: number; pastillas: number }[];
  presion: string | null;
  categoria: CategoriaPA | null;
  estado?: 'visto' | 'tratamiento' | 'le-toca' | 'sin-venir' | 'sin-visitas' | 'ya-no-viene';
  /** En las cifras del resumen: lo que suma este paciente (visitas contadas, pastillas, cumplimiento promedio). */
  aporte?: { visitas: number; pastillas: number; cumplimiento: number | null; entregas?: number };
};
export const pacientesDePlanilla = (f: { from: string; to: string; columna: string; communityId?: number }) => api<PacienteDeCifra[]>(`/reports/planilla/pacientes${query(f)}`);
export const pacientesDeDonantes = (f: { anio: number; trimestre?: number; columna: string }) => api<PacienteDeCifra[]>(`/reports/donantes/pacientes${query(f)}`);
/** Los pacientes que atendió quien consulta en una de sus jornadas (Mi panel). */
export const pacientesDeMiJornada = (clave: string) => api<PacienteDeCifra[]>(`/stats/mio/jornada${query({ clave })}`);
/** Un comentario de visita para el reporte de comentarios. vinoAnterior: si vino a la ronda (trimestre) anterior. */
export type ComentarioVisita = {
  visitaId: number;
  fecha: string;
  comentario: string | null;
  motivo: string | null;
  domicilio: boolean;
  extraordinaria?: boolean;
  nueva: boolean;
  paciente: { id: number; patientCode: string; firstName: string; lastName: string; gender: Genero; birthDate: string; birthDateIsEstimated: boolean };
  batey: { id: number; name: string };
  presion: string | null;
  categoria: CategoriaPA | null;
  cumplimiento: number | null;
  medico: string;
  anterior: string | null;
  vinoAnterior: 'si' | 'no' | 'primera';
  rondasSinVenir: number | null;
};
export const comentariosVisitas = (f: FiltroReporte) => api<ComentarioVisita[]>(`/reports/comentarios${query(f)}`);
export const pacientesDeResumen = (f: FiltroReporte & { cifra: string }) => api<PacienteDeCifra[]>(`/reports/summary/pacientes${query(f)}`);
export const pacientesDeRonda = (f: { columna: string; communityId?: number }) => api<PacienteDeCifra[]>(`/reports/ronda/pacientes${query(f)}`);
export type DestinatariosPlanilla = { correoConfigurado: boolean; usuarios: { id: number; nombre: string; email: string; rol: string; confirmado: boolean }[]; otrosCorreos: string[] };
export const destinatariosPlanilla = () => api<DestinatariosPlanilla>('/reports/planilla/destinatarios');
export type DatosEnvioPlanilla = { from: string; to: string; periodo: string; destinatarios: number[]; correos: string[]; nota?: string };
export const enviarPlanilla = (d: DatosEnvioPlanilla) => enviar<{ enviados: number; simulado: boolean; para: string[] }>('/reports/planilla/enviar', 'POST', d);
export const listarMedicos = (f: FiltroReporte, eliminados = false) => api<ListaMedicos>(`/doctors${query({ ...f, eliminados: eliminados ? 'true' : undefined })}`);
export const detalleMedico = (id: number, f: FiltroReporte) => api<DetalleMedico>(`/doctors/${id}${query(f)}`);
/** Los pacientes detrás de un logro del médico o de una de sus jornadas (columna "jornada:<clave>"). */
export const pacientesDeMedico = (id: number, f: FiltroReporte & { columna: string }) => api<PacienteDeCifra[]>(`/doctors/${id}/pacientes${query(f)}`);
export const compararMedicos = (ids: number[], f: FiltroReporte) => api<ComparacionMedicos>(`/doctors/compare${query({ ...f, ids: ids.join(',') })}`);
export const restaurarRegistro = (id: number) => enviar<{ visitaId: number; pacienteId: number }>(`/audit-logs/${id}/restaurar`, 'POST');
export type FiltroAuditoria = { page: number; limit?: number; userId?: number; entity?: string; action?: string; desde?: string; hasta?: string; entityId?: number };
export const listarAuditoria = (f: FiltroAuditoria) => api<Paginado<RegistroAuditoria>>(`/audit-logs${query({ limit: 50, ...f })}`);
export const filtrosAuditoria = () => api<FiltrosAuditoria>('/audit-logs/filtros');

/* Revisión de datos */
export const casosRevision = (f: { tipo?: TipoCaso; descartados?: boolean }) => api<RevisionCasos>(`/revision${query({ tipo: f.tipo, descartados: f.descartados ? "true" : undefined })}`);
export const revisionPaciente = (id: number) => api<RevisionPaciente>(`/revision/pacientes/${id}`);
export const unirPacientes = (conservarId: number, eliminarId: number) =>
  enviar<{ conservado: { id: number; codigo: string }; eliminado: { patientCode: string }; visitas: number[] }>('/revision/unir', 'POST', { conservarId, eliminarId });
export type DatosSeparar = {
  visitIds: number[];
  firstName: string;
  lastName: string;
  gender: Genero;
  birthDate: string;
  birthDateIsEstimated: boolean;
  communityId: number;
  address?: string;
};
export const separarPaciente = (id: number, d: DatosSeparar) => enviar<{ nuevo: { id: number; codigo: string; nombre: string } }>(`/revision/pacientes/${id}/separar`, 'POST', d);
/** Pasa visitas a una ficha que ya existe (código compartido: la otra persona ya tiene su ficha). */
export const moverVisitas = (id: number, d: { visitIds: number[]; destinoId: number }) =>
  enviar<{ original: { id: number; codigo: string; nombre: string }; destino: { id: number; codigo: string; nombre: string }; visitas: number[] }>(`/revision/pacientes/${id}/mover`, 'POST', d);
export type DatosCorregir = { clave: string; firstName?: string; lastName?: string; gender?: Genero; birthDate?: string; birthDateIsEstimated?: boolean };
export const corregirPaciente = (id: number, d: DatosCorregir) => enviar<Paciente>(`/revision/pacientes/${id}/corregir`, 'POST', d);
export const decidirCaso = (d: { clave: string; estado: 'RESUELTO' | 'DESCARTADO'; nota?: string }) => enviar<unknown>('/revision/decisiones', 'POST', d);
export const reabrirCaso = (id: number) => enviar<unknown>(`/revision/decisiones/${id}`, 'DELETE');

/* Bajas */
export const darDeBaja = (id: number, d: { motivo: MotivoBaja; fecha: string; detalle?: string }) => enviar<Paciente>(`/patients/${id}/baja`, 'POST', d);
export const reactivarPaciente = (id: number) => enviar<Paciente>(`/patients/${id}/reactivar`, 'POST');
export const eliminarPaciente = (id: number) => enviar<{ id: number; codigo: string }>(`/patients/${id}`, 'DELETE');
export const regenerarCodigoPaciente = (id: number) => enviar<Paciente>(`/patients/${id}/regenerar-codigo`, 'POST');
export const cambiarCodigoPaciente = (id: number, codigo: string) => enviar<Paciente>(`/patients/${id}/codigo`, 'POST', { codigo });

/* Metas, donantes, mapa */
export const metasAnio = (anio: number, batey?: number) => api<MetasAnio>(`/metas/${anio}${batey ? `?batey=${batey}` : ''}`);
/** Los pacientes detrás de un indicador de Metas (del año, o de un trimestre t). */
export const pacientesDeMeta = (anio: number, f: { indicador: string; t?: number; batey?: number }) => api<PacienteDeCifra[]>(`/metas/${anio}/pacientes${query(f)}`);
export const guardarMetas = (anio: number, valores: Partial<Record<ClaveIndicador, number | null>>, batey?: number) =>
  enviar<MetasAnio>(`/metas/${anio}${batey ? `?batey=${batey}` : ''}`, 'PUT', { valores });
/** trimestre null = año completo */
export const reporteDonantes = (anio: number, trimestre: number | null) => api<ReporteDonantes>(`/reports/donantes?anio=${anio}${trimestre ? `&trimestre=${trimestre}` : ''}`);
/** Etiquetas Avery 5160 (30 por hoja): cada lote son hasta 3 líneas repetidas `cantidad` veces. */
export type LineaEtiqueta = { texto: string; negrita?: boolean; rojo?: boolean; numerosEnRojo?: boolean };
export type LoteEtiquetas = { lineas: LineaEtiqueta[]; cantidad: number };
/** usadas: posiciones (1–30) de la primera hoja que ya están usadas; el PDF las salta. */
export const descargarEtiquetas = (d: { lotes: LoteEtiquetas[]; usadas: number[]; ajuste: { x: number; y: number } }) => descargarConDatos('/etiquetas/pdf', d, 'etiquetas.pdf');
export const indicacionesEtiquetas = () => api<Record<string, string>>('/etiquetas/indicaciones');
export const guardarIndicacionEtiqueta = (medicationId: number, texto: string) => enviar<Record<string, string>>('/etiquetas/indicaciones', 'PUT', { medicationId, texto });
export const descargarPdfDonantes = (anio: number, trimestre: number | null) =>
  descargar(`/reports/donantes/pdf?anio=${anio}${trimestre ? `&trimestre=${trimestre}` : ''}`, `informe-light-a-candle_${trimestre ? `${anio}-T${trimestre}` : anio}.pdf`);
export const guardarTextoDonantes = (anio: number, trimestre: number | null, texto: string) =>
  enviar<{ texto: string }>('/reports/donantes/texto', 'PUT', { anio, trimestre, texto });
export const indicadoresBateyes = () => api<IndicadorBatey[]>('/reports/bateyes');

/* No vino */
export type DatosNoVino = {
  fecha: string;
  motivo: MotivoInasistencia;
  nota?: string;
  clienteId?: string;
  /** No estaba, pero se le dejó el tratamiento con alguien */
  tratamiento?: { recibioNombre?: string; recibioParentesco: Parentesco; items: { medicationId: number; cantidad: number }[]; nota?: string };
};
export const marcarNoVino = (id: number, d: DatosNoVino) => enviar<unknown>(`/patients/${id}/no-vino`, 'POST', d);
export const quitarNoVino = (id: number, fecha: string) => enviar<unknown>(`/patients/${id}/no-vino/${fecha}`, 'DELETE');

/* Entregas de medicamentos */
export type DatosEntrega = {
  clienteId?: string;
  patientId: number;
  recibio?: RecibioEntrega;
  recibioNombre?: string;
  nota?: string;
};
export const pendientesDeEntrega = (communityId?: number) =>
  api<{ pacientes: PacienteConPendientes[]; existencia: Record<number, number> }>(`/entregas/pendientes${query({ communityId })}`);
export const conteoPendientesEntrega = () => api<{ pacientes: number; pastillas: number }>('/entregas/pendientes/conteo');
export const entregasDeHoy = (communityId?: number) => api<Entrega[]>(`/entregas/hoy${query({ communityId })}`);
export const entregasDelPaciente = (id: number) => api<EntregasDelPaciente>(`/entregas/paciente/${id}`);
export const entregarPendientes = (d: DatosEntrega & { items: { prescriptionId: number; cantidad: number }[] }) => enviar<Entrega>('/entregas', 'POST', d);
export const registrarReposicion = (d: DatosEntrega & { motivo: MotivoReposicion; items: { medicationId: number; cantidad: number }[] }) =>
  enviar<Entrega>('/entregas/reposicion', 'POST', d);
export const obtenerEntrega = (id: number) => api<Entrega & { patient: PacienteConPendientes['paciente'] }>(`/entregas/${id}`);
export type DatosDevolucion = { items: { entregaItemId: number; cantidad: number }[]; motivo: MotivoDevolucion; destino: DestinoDevolucion; nota?: string };
export const devolverEntrega = (id: number, d: DatosDevolucion) => enviar<Entrega>(`/entregas/${id}/devolucion`, 'POST', d);
/** Corregir quién entregó: un usuario (entregadoPorId) o solo el nombre de alguien sin cuenta. */
export const editarEntrega = (id: number, d: { entregadoPorId?: number; entregadoPorNombre?: string }) => enviar<Entrega>(`/entregas/${id}`, 'PATCH', d);
export const reporteEntregas = (f: { desde?: string; hasta?: string; communityId?: number }) => api<ReporteEntregas>(`/entregas/reporte${query(f)}`);
/** Los pacientes detrás de una cifra del reporte de entregas (cifra: "batey:3,via:mesa,medicamento:…"). */
export const pacientesDeEntregas = (f: { desde?: string; hasta?: string; communityId?: number; cifra: string }) => api<PacienteDeCifra[]>(`/entregas/reporte/pacientes${query(f)}`);
export const preparacionJornada = (id: number) => api<PreparacionJornada>(`/jornadas/${id}/preparacion`);
export type SinConsulta = { paciente: { id: number; patientCode: string; firstName: string; lastName: string; batey: string }; rondas: number; ultimaConsulta: string | null; ultimaEntrega: string; con: string | null };
export const pacientesSinConsulta = () => api<SinConsulta[]>('/entregas/sin-consulta');
