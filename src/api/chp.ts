import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query';
import { api, descargar, enviar } from './client';
import type { Jornada, MotivoInasistencia, Paginado, UsoChp } from './tipos';

/**
 * CHP (Child Health Promotion): niños de 0 a 5 años y sus controles de crecimiento. Vive aparte de
 * hipertensión: sus propias rutas (/chp/…), sus propias claves de consulta (chp-…) y nada de esto
 * entra en las cifras de HTA.
 */

export type FuenteFecha = 'ACTA' | 'TARJETA_VACUNAS' | 'DICHO_TUTOR' | 'EDAD_APROXIMADA';
export type Parentesco = 'MADRE' | 'PADRE' | 'ABUELO' | 'TIO' | 'HERMANO' | 'OTRO';
export type MotivoBaja = 'EGRESO_EDAD' | 'FALLECIDO' | 'MUDANZA' | 'ABANDONO' | 'OTRO';
export type TipoControl = 'JORNADA' | 'SEGUIMIENTO';
export type Grado = 'SEVERA' | 'MODERADA' | 'NORMAL';
export type Exceso = 'OBESIDAD' | 'SOBREPESO' | 'RIESGO_SOBREPESO' | 'NORMAL';

export const FUENTES: Record<FuenteFecha, string> = {
  ACTA: 'Acta de nacimiento',
  TARJETA_VACUNAS: 'Tarjeta de vacunas',
  DICHO_TUTOR: 'La dijo el tutor',
  EDAD_APROXIMADA: 'Edad aproximada',
};
export const PARENTESCOS: Record<Parentesco, string> = {
  MADRE: 'Madre',
  PADRE: 'Padre',
  ABUELO: 'Abuelo/a',
  TIO: 'Tío/a',
  HERMANO: 'Hermano/a',
  OTRO: 'Otro',
};
export const MOTIVOS_BAJA: Record<MotivoBaja, string> = {
  EGRESO_EDAD: 'Cumplió 5 años',
  FALLECIDO: 'Falleció',
  MUDANZA: 'Se mudó',
  ABANDONO: 'Dejó de venir',
  OTRO: 'Otro motivo',
};
export const USOS: Record<UsoChp, string> = {
  DESPARASITANTE: 'Desparasitante',
  VITAMINA_A: 'Vitamina A',
  MULTIVITAMINA: 'Vitamina',
  SUPLEMENTO: 'Asistencia especial',
};

export type ControlChp = {
  id: number;
  ninoId: number;
  fecha: string;
  tipo: TipoControl;
  atendioId: number | null;
  atendioNombre: string | null;
  clienteId: string | null;
  createdAt: string;
  pesoKg: number | null;
  tallaCm: number | null;
  posicion: 'ACOSTADO' | 'DE_PIE' | null;
  /** Histórico de WHO Anthro: menor de 2 años anotado «de pie», aunque la fundación los mide acostados. */
  posicionDudosa: boolean;
  edema: boolean;
  perimetroCefalicoCm: number | null;
  perimetroBraquialCm: number | null;
  edadDias: number;
  edadAproximada: boolean;
  tallaCorregidaCm: number | null;
  imc: number | null;
  zPesoEdad: number | null;
  zTallaEdad: number | null;
  zPesoTalla: number | null;
  zImcEdad: number | null;
  zCefalicoEdad: number | null;
  zBraquialEdad: number | null;
  marcas: string[];
  aguda: Grado | null;
  cronica: Grado | null;
  bajoPeso: Grado | null;
  exceso: Exceso | null;
  gravedad: number;
  notas: string | null;
  avisos?: string[];
  dosis?: DosisChp[];
};

export type DosisChp = {
  id: number;
  ninoId: number;
  controlId: number | null;
  medicationId: number;
  uso: UsoChp;
  cantidad: number;
  dosisTexto: string | null;
  fecha: string;
  registradoPorId: number | null;
  registradoPorNombre: string | null;
  medication: { id: number; name: string; concentration: string };
};

export type Nino = {
  id: number;
  codigo: string;
  communityId: number;
  community: { id: number; name: string };
  nombre: string;
  apellido: string;
  sexo: 'MALE' | 'FEMALE';
  fechaNacimiento: string;
  fuenteFecha: FuenteFecha;
  edadDichaMeses: number | null;
  edadDichaEn: string | null;
  tutorNombre: string | null;
  tutorParentesco: Parentesco | null;
  tutorTelefono: string | null;
  direccion: string | null;
  notas: string | null;
  consentimientoDatos: boolean;
  fechaBaja: string | null;
  motivoBaja: MotivoBaja | null;
  detalleBaja: string | null;
  clienteId: string | null;
  createdAt: string;
  ultimoControl: string | null;
  ultimaGravedad: number | null;
  edadDias: number;
};

export type NinoListado = Nino & { ultimo: ControlChp | null };
export type Sugerencia = {
  uso: UsoChp;
  toca: boolean;
  dosisTexto: string | null;
  motivo: string;
};
/** Foto del niño, guardada en WebP (ancho y alto en píxeles, bytes ya comprimida). */
export type FotoChp = {
  id: number;
  ninoId: number;
  fecha: string;
  comentario: string | null;
  url: string;
  bytes: number;
  ancho: number;
  alto: number;
  subidaPor: string | null;
  createdAt: string;
};
export type FichaNino = Nino & {
  controles: ControlChp[];
  dosis: DosisChp[];
  /** Puede faltar en una ficha guardada en el dispositivo antes de que existieran las fotos. */
  fotos?: FotoChp[];
  egresado: boolean;
  ultimasDosis: Partial<Record<UsoChp, number>>;
  sugerencias: Sugerencia[];
};
export type CasoSevero = Nino & {
  ultimo: ControlChp;
  detectadoEl: string;
  ultimoSeguimiento: string | null;
  seguimientos: number;
  diasSinSeguimiento: number;
};
export type MedicamentoChp = {
  id: number;
  name: string;
  concentration: string;
  usoChp: UsoChp | null;
  disponible: number;
};

export type FiltroNinos = {
  page?: number;
  limit?: number;
  buscar?: string;
  communityId?: number;
  estado?: 'ACTIVOS' | 'EGRESADOS' | 'BAJA' | 'TODOS';
  gravedadMinima?: number;
  sinControl?: boolean;
  orden?: 'nombre' | 'codigo' | 'edad' | 'batey' | 'ultimo' | 'resultado';
  dir?: 'asc' | 'desc';
};

export type DatosNino = {
  communityId: number;
  nombre: string;
  apellido: string;
  sexo: 'MALE' | 'FEMALE';
  fuenteFecha: FuenteFecha;
  fechaNacimiento?: string;
  edadAproximada?: { anios?: number; meses?: number; dichaEn?: string };
  tutorNombre?: string | null;
  tutorParentesco?: Parentesco | null;
  tutorTelefono?: string | null;
  direccion?: string | null;
  notas?: string | null;
  consentimientoDatos?: boolean;
  clienteId?: string;
};
export type Medidas = {
  pesoKg?: number | null;
  tallaCm?: number | null;
  posicion?: 'ACOSTADO' | 'DE_PIE' | null;
  edema?: boolean;
  perimetroCefalicoCm?: number | null;
  perimetroBraquialCm?: number | null;
  notas?: string | null;
};
export type DatosDosis = {
  medicationId: number;
  cantidad: number;
  dosisTexto?: string;
};
export type DatosControl = Medidas & {
  ninoId?: number;
  ninoClienteId?: string;
  fecha?: string;
  tipo?: TipoControl;
  dosis?: DatosDosis[];
  clienteId?: string;
};

const consulta = (f: Record<string, string | number | boolean | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== '' && v !== false) q.set(k, String(v));
  return q.toString();
};

export type FiltroRegistrosChp = {
  page?: number;
  limit?: number;
  buscar?: string;
  communityId?: number;
  desde?: string;
  hasta?: string;
  tipo?: TipoControl;
  gravedad?: number;
  primeraVez?: boolean;
  problema?: 'aguda' | 'talla' | 'peso' | 'obesidad' | 'edema';
  sexo?: 'MALE' | 'FEMALE';
  edad?: 'menor1' | '1a2' | '2a5';
  origen?: 'app' | 'anthro';
  atendioId?: number;
  registroDesde?: string;
  registroHasta?: string;
  orden?: 'registro' | 'fecha' | 'nino' | 'batey' | 'tipo' | 'peso' | 'talla' | 'resultado' | 'atendio';
  dir?: 'asc' | 'desc';
};
export type RegistroChp = ControlChp & {
  primeraVez: boolean;
  nino: Pick<Nino, 'id' | 'codigo' | 'nombre' | 'apellido' | 'sexo' | 'fechaNacimiento' | 'tutorNombre' | 'direccion' | 'community'>;
};
export type RegistrosChp = { data: RegistroChp[]; meta: { total: number; ninos: number; page: number; limit: number; lastPage: number } };
export const listarRegistrosChp = (f: FiltroRegistrosChp) => api<RegistrosChp>(`/chp/controles?${consulta(f)}`);
export const listarAtendieronChp = () => api<{ id: number; nombre: string; controles: number }[]>('/chp/controles/atendieron');
export const useAtendieronChp = () => useQuery({ queryKey: ['chp-atendieron'], queryFn: listarAtendieronChp, staleTime: 5 * 60_000 });
export const useRegistrosChp = (f: FiltroRegistrosChp) =>
  useQuery({ queryKey: ['chp-registros', f], queryFn: () => listarRegistrosChp(f), placeholderData: keepPreviousData });
export const listarNinos = (f: FiltroNinos) => api<Paginado<NinoListado>>(`/chp/ninos?${consulta(f)}`);
export const obtenerNino = (id: number) => api<FichaNino>(`/chp/ninos/${id}`);
export const listarSeveros = (communityId?: number) => api<CasoSevero[]>(`/chp/severos${communityId ? `?communityId=${communityId}` : ''}`);
export const listarMedicamentosChp = () => api<MedicamentoChp[]>('/chp/medicamentos');
export const crearNino = (d: DatosNino) => enviar<Nino>('/chp/ninos', 'POST', d);
export const editarNino = (id: number, d: Partial<DatosNino>) => enviar<Nino & { controlesRecalculados: number }>(`/chp/ninos/${id}`, 'PATCH', d);
export const darDeBajaNino = (id: number, d: { motivo: MotivoBaja; detalle?: string; fecha?: string }) => enviar<Nino>(`/chp/ninos/${id}/baja`, 'POST', d);
export const reactivarNino = (id: number) => enviar<Nino>(`/chp/ninos/${id}/reactivar`, 'POST');
export const darDosis = (ninoId: number, dosis: DatosDosis[]) => enviar<unknown>(`/chp/ninos/${ninoId}/dosis`, 'POST', { dosis });
export const crearControl = (d: DatosControl) => enviar<ControlChp>('/chp/controles', 'POST', d);
export const editarControl = (id: number, d: Medidas & { fecha?: string; tipo?: TipoControl }) => enviar<ControlChp>(`/chp/controles/${id}`, 'PATCH', d);
export const eliminarControl = (id: number) => enviar<unknown>(`/chp/controles/${id}`, 'DELETE');
export const subirFotoChp = (ninoId: number, foto: Blob, d: { fecha: string; comentario?: string }) => {
  const fd = new FormData();
  fd.append('file', foto, 'foto.jpg');
  fd.append('fecha', d.fecha);
  if (d.comentario?.trim()) fd.append('comentario', d.comentario.trim());
  return enviar<FotoChp>(`/chp/ninos/${ninoId}/fotos`, 'POST', fd);
};
export const editarFotoChp = (id: number, d: { fecha?: string; comentario?: string }) => enviar<FotoChp>(`/chp/fotos/${id}`, 'PATCH', d);
export const eliminarFotoChp = (id: number) => enviar<unknown>(`/chp/fotos/${id}`, 'DELETE');
export const eliminarDosis = (id: number) => enviar<unknown>(`/chp/dosis/${id}`, 'DELETE');

export const useNinos = (f: FiltroNinos) =>
  useQuery({
    queryKey: ['chp-ninos', f],
    queryFn: () => listarNinos(f),
    placeholderData: keepPreviousData,
  });
export const useNino = (id: number) =>
  useQuery({
    queryKey: ['chp-nino', id],
    queryFn: () => obtenerNino(id),
    enabled: id > 0,
  });
export const useSeveros = (communityId?: number) =>
  useQuery({
    queryKey: ['chp-severos', communityId ?? null],
    queryFn: () => listarSeveros(communityId),
  });
export const useMedicamentosChp = () => useQuery({ queryKey: ['chp-medicamentos'], queryFn: listarMedicamentosChp });

/** Lo que cambia al registrar algo de CHP. Las claves de HTA no se tocan, salvo el inventario. */
export function refrescarChp(cliente: QueryClient, ninoId?: number) {
  for (const k of [['chp-ninos'], ['chp-severos'], ['chp-medicamentos'], ['medicamentos'], ['chp-jornada'], ['chp-jornadas'], ['chp-bateyes'], ...(ninoId ? [['chp-nino', ninoId]] : [])]) cliente.invalidateQueries({ queryKey: k });
}

/**
 * Deja en el dispositivo los niños de un batey con su ficha, para registrar controles sin internet.
 */
export async function descargarNinosDeBatey(cliente: QueryClient, communityId: number, alAvanzar: (hechos: number, total: number) => void) {
  const fresco = { staleTime: 0 };
  await cliente.fetchQuery({
    queryKey: ['chp-medicamentos'],
    queryFn: listarMedicamentosChp,
    ...fresco,
  });
  const filtro: FiltroNinos = {
    communityId,
    estado: 'ACTIVOS',
    limit: 500,
    page: 1,
  };
  const lista = await cliente.fetchQuery({
    queryKey: ['chp-ninos', filtro],
    queryFn: () => listarNinos(filtro),
    ...fresco,
  });
  const cola = [...lista.data];
  let hechos = 0;
  alAvanzar(0, cola.length);
  const trabajador = async () => {
    for (let n = cola.shift(); n; n = cola.shift()) {
      const id = n.id;
      await cliente
        .fetchQuery({
          queryKey: ['chp-nino', id],
          queryFn: () => obtenerNino(id),
          ...fresco,
        })
        .catch(() => undefined);
      alAvanzar(++hechos, lista.data.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, trabajador));
  return lista.data.length;
}

/* ───────────── Jornadas de CHP ───────────── */

export type CharlaChp = { ninos: number; adultos: number; comentario?: string | null; registradaPor?: string | null };
export type JornadaChp = Omit<Jornada, 'resumen'> & { programa: 'CHP'; resumen: { totales: TotalesJornadaChp } | null; charlaChp?: CharlaChp | null };
export type TotalesJornadaChp = {
  inscritos: number;
  esperados: number;
  atendidos: number;
  faltan: number;
  noVino: number;
  nuevos: number;
  conDosis: number;
  detectados: {
    agudaSevera: number;
    agudaModerada: number;
    tallaBajaSevera: number;
    tallaBaja: number;
    bajoPesoSevero: number;
    bajoPeso: number;
    sobrepeso: number;
    obesidad: number;
    severos: number;
  };
};
export type NinoDeJornada = {
  id: number;
  codigo: string;
  nombre: string;
  apellido: string;
  sexo: 'MALE' | 'FEMALE';
  fuenteFecha: FuenteFecha;
  edadDias: number;
  tutorNombre: string | null;
  tutorTelefono: string | null;
  direccion: string | null;
  esperado: boolean;
  vinoEnLaRonda: boolean;
  nuevo: boolean;
  enRiesgo: boolean;
  gravedadAnterior: number | null;
  atendido: {
    controlId: number;
    tipo: TipoControl;
    gravedad: number;
    aguda: Grado | null;
    cronica: Grado | null;
    bajoPeso: Grado | null;
    exceso: Exceso | null;
    edema: boolean;
    atendioNombre: string | null;
  } | null;
  dosis: number;
  noVino: { motivo: MotivoInasistencia; nota: string | null } | null;
};
export type DetalleJornadaChp = { jornada: JornadaChp; ronda: { desde: string; meses: number }; totales: TotalesJornadaChp; ninos: NinoDeJornada[]; cerrada: boolean };
export type BateyChp = { communityId: number; batey: string; ninos: number; ultima: { id: number; fecha: string } | null; proxima: { id: number; fecha: string } | null; enEstaRonda: boolean };
export type DatosJornadaChp = { communityId?: number; fecha?: string; responsableId?: number | null; notas?: string | null };
export type FiltroJornadasChp = { desde?: string; hasta?: string; communityId?: number; estado?: 'PLANIFICADA' | 'CERRADA' | 'CANCELADA' };

export const listarJornadasChp = (f: FiltroJornadasChp = {}) => api<JornadaChp[]>(`/chp/jornadas?${consulta(f)}`);
export const obtenerJornadaChp = (id: number) => api<DetalleJornadaChp>(`/chp/jornadas/${id}`);
export const bateyesChp = () => api<BateyChp[]>('/chp/jornadas/bateyes');
export const responsablesChp = () => api<{ id: number; firstName: string; lastName: string }[]>('/chp/jornadas/responsables');
export const crearJornadaChp = (d: DatosJornadaChp) => enviar<JornadaChp>('/chp/jornadas', 'POST', d);
export const editarJornadaChp = (id: number, d: DatosJornadaChp) => enviar<JornadaChp>(`/chp/jornadas/${id}`, 'PATCH', d);
export const cancelarJornadaChp = (id: number) => enviar<JornadaChp>(`/chp/jornadas/${id}/cancelar`, 'POST');
export const reabrirJornadaChp = (id: number) => enviar<JornadaChp>(`/chp/jornadas/${id}/reabrir`, 'POST');
export const cerrarJornadaChp = (id: number, charla?: CharlaChp) => enviar<JornadaChp>(`/chp/jornadas/${id}/cerrar`, 'POST', { charla });
export const guardarCharlaChp = (id: number, charla: CharlaChp | null) =>
  charla ? enviar<JornadaChp>(`/chp/jornadas/${id}/charla`, 'PUT', charla) : enviar<JornadaChp>(`/chp/jornadas/${id}/charla`, 'DELETE');
export type DatosNoVinoChp = { fecha: string; motivo: MotivoInasistencia; nota?: string; clienteId?: string };
export const marcarNoVinoChp = (ninoId: number, d: DatosNoVinoChp) => enviar<unknown>(`/chp/ninos/${ninoId}/no-vino`, 'POST', d);
export const quitarNoVinoChp = (ninoId: number, fecha: string) => enviar<unknown>(`/chp/ninos/${ninoId}/no-vino/${fecha}`, 'DELETE');

export const useJornadasChp = (f: FiltroJornadasChp = {}) => useQuery({ queryKey: ['chp-jornadas', f], queryFn: () => listarJornadasChp(f) });
export const useJornadaChp = (id: number) => useQuery({ queryKey: ['chp-jornada', id], queryFn: () => obtenerJornadaChp(id), enabled: id > 0 });
export const useBateyesChp = () => useQuery({ queryKey: ['chp-bateyes'], queryFn: bateyesChp });
export const useResponsablesChp = () => useQuery({ queryKey: ['chp-responsables'], queryFn: responsablesChp });

/* ───────────── Reporte de CHP para el donante ───────────── */

/** Las cifras del reporte, en el orden del reporte que se envía. */
export const CIFRAS_NINOS = ['evaluados', 'desnutridos', 'mejoraron', 'asistencia', 'mejoraronAsistencia', 'noMejoraronAsistencia', 'multivitamina', 'desparasitante', 'vitaminaA'] as const;
export type CifraNinosChp = (typeof CIFRAS_NINOS)[number];
export type CifrasChp = Record<CifraNinosChp, number> & { charlas: number; charlaNinos: number; charlaAdultos: number };
export type ClaveCifraChp = keyof CifrasChp;
export const CLAVES_CIFRAS: ClaveCifraChp[] = [...CIFRAS_NINOS, 'charlas', 'charlaNinos', 'charlaAdultos'];

/** Nombre en español y el texto de la fila del reporte en inglés. */
export const CIFRAS: Record<ClaveCifraChp, { nombre: string; ingles: string; ayuda?: string }> = {
  evaluados: { nombre: 'Niños evaluados', ingles: '# of children evaluated' },
  desnutridos: { nombre: 'Desnutridos', ingles: '# of malnourished children', ayuda: 'Su último control del período: desnutrición moderada o severa (aguda, crónica o bajo peso). El sobrepeso no cuenta.' },
  mejoraron: { nombre: 'Desnutridos que mejoraron', ingles: '# of malnourished children to show improvement', ayuda: 'Tenían desnutrición en el control anterior y en el último bajó el grado.' },
  asistencia: { nombre: 'Recibieron asistencia especial', ingles: '# of children to receive special assistance' },
  mejoraronAsistencia: { nombre: 'Mejoraron con la asistencia', ingles: '# of children to improve from special assistance', ayuda: 'Recibieron asistencia entre su control anterior y el último, y bajó el grado de desnutrición.' },
  noMejoraronAsistencia: { nombre: 'No mejoraron o empeoraron con la asistencia', ingles: '# of children who did not improve/worsened after special assistance' },
  multivitamina: { nombre: 'Recibieron vitamina', ingles: '# of children to receive 30 days of vitamins' },
  desparasitante: { nombre: 'Recibieron desparasitante', ingles: '# of children to receive piperazine' },
  vitaminaA: { nombre: 'Recibieron vitamina A', ingles: '(no va en el reporte)' },
  charlas: { nombre: 'Charlas', ingles: '# of charlas covered by this grant' },
  charlaNinos: { nombre: 'Niños en las charlas', ingles: '# of children participating in charlas' },
  charlaAdultos: { nombre: 'Adultos en las charlas', ingles: '# of adults participating in charlas' },
};

export type PeriodoChp = { desde: string; hasta: string };
export type CharlaDeReporte = { jornadaId: number; fecha: string; communityId: number; batey: string; ninos: number; adultos: number; comentario: string | null };
export type ReporteChp = {
  periodo: PeriodoChp;
  /** Parte del período sale del formulario «Cantidad Diaria» de antes de la app (totales sin niños). */
  historico: boolean;
  /** La vitamina, el desparasitante, la asistencia o las charlas incluyen días del formulario. */
  historicoDosis: boolean;
  inicioApp: string;
  inicioDosisApp: string;
  totales: CifrasChp;
  /** communityId null: un batey del histórico que no está en la app. */
  bateyes: { communityId: number | null; batey: string; fechas: string[]; cifras: CifrasChp }[];
  charlas: CharlaDeReporte[];
};
export type AnualChp = {
  anio: number;
  /** Antes de este día las cifras son del formulario histórico y no se abren. */
  inicioApp: string;
  /** Hasta este día las dosis, la asistencia y las charlas salen del formulario. */
  inicioDosisApp: string;
  periodos: PeriodoChp[];
  metas: Partial<Record<ClaveCifraChp, number>>;
  metasGuardadas: boolean;
  anterior: { periodo: PeriodoChp; cifras: CifrasChp } | null;
  trimestres: { periodo: PeriodoChp; cifras: CifrasChp | null }[];
  alAnio: { periodo: PeriodoChp; cifras: CifrasChp } | null;
};
export type AnioChp = { anio: number; periodos: PeriodoChp[]; metas: Partial<Record<ClaveCifraChp, number>>; guardado: boolean; updatedAt: string | null; updatedBy: string | null };
export type NinoDeCifra = {
  id: number;
  codigo: string;
  nombre: string;
  apellido: string;
  sexo: 'MALE' | 'FEMALE';
  communityId: number;
  batey: string;
  ultimoControl: { id: number; fecha: string; tipo: TipoControl; nivel: number; gravedad: number } | null;
  edadDias: number | null;
  controlAnterior: { fecha: string; nivel: number } | null;
};

export const reporteChp = (p: PeriodoChp) => api<ReporteChp>(`/chp/reportes?${consulta(p)}`);
export const anualChp = (anio: number) => api<AnualChp>(`/chp/reportes/anual/${anio}`);
export const anioChp = (anio: number) => api<AnioChp>(`/chp/reportes/anio/${anio}`);
export const guardarAnioChp = (anio: number, d: { periodos: PeriodoChp[]; metas: Partial<Record<ClaveCifraChp, number | null>> }) => enviar<unknown>(`/chp/reportes/anio/${anio}`, 'PUT', d);
export const ninosDeCifraChp = (p: PeriodoChp & { cifra: CifraNinosChp; communityId?: number }) => api<NinoDeCifra[]>(`/chp/reportes/ninos?${consulta(p)}`);
/** trimestre 1 a 4, o 'anio' para el año completo. */
export const descargarWordChp = (anio: number, trimestre: number | 'anio') =>
  descargar(`/chp/reportes/word?anio=${anio}&trimestre=${trimestre}`, trimestre === 'anio' ? `CHP-reporte-${anio}-anual.docx` : `CHP-reporte-${anio}-T${trimestre}.docx`);

export const useReporteChp = (p: PeriodoChp | null) => useQuery({ queryKey: ['chp-reporte', p], queryFn: () => reporteChp(p!), enabled: !!p, placeholderData: keepPreviousData });
export const useAnualChp = (anio: number) => useQuery({ queryKey: ['chp-anual', anio], queryFn: () => anualChp(anio), placeholderData: keepPreviousData });
export const useAnioChp = (anio: number) => useQuery({ queryKey: ['chp-anio', anio], queryFn: () => anioChp(anio) });
export const useNinosDeCifraChp = (p: (PeriodoChp & { cifra: CifraNinosChp; communityId?: number }) | null) =>
  useQuery({ queryKey: ['chp-cifra', p], queryFn: () => ninosDeCifraChp(p!), enabled: !!p });
