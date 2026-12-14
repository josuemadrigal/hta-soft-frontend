/**
 * Programas de la fundación. El rol dice qué puede hacer cada usuario y sus programas, dónde: un permiso
 * de un programa solo vale si el usuario trabaja en él. Es la misma regla que el backend
 * (permisosEfectivos en src/auth/permisos.ts), que es quien la hace cumplir.
 */
export type Programa = 'HTA' | 'CHP';
export const PROGRAMAS: Programa[] = ['HTA', 'CHP'];
export const NOMBRE_PROGRAMA: Record<Programa, string> = {
  HTA: 'Hipertensión',
  CHP: 'Niños (CHP)',
};
export const DESCRIPCION_PROGRAMA: Record<Programa, string> = {
  HTA: 'Pacientes hipertensos: visitas, recetas y entregas',
  CHP: 'Child Health Promotion: crecimiento de niños de 0 a 5 años',
};

/** Los permisos de HTA (los grupos "Hipertensión" del catálogo del backend). Los de CHP empiezan con "chp.". */
const PERMISOS_HTA = new Set([
  'pacientes.ver',
  'pacientes.editar',
  'visitas.registrar',
  'visitas.editar',
  'visitas.administrar',
  'jornadas.planificar',
  'entregas.registrar',
  'entregas.editar',
  'reportes.ver',
  'metas.gestionar',
  'medicos.ver',
  'clasificacion.gestionar',
  'datos.revisar',
]);

export const programaDelPermiso = (p: string): Programa | null => (p.startsWith('chp.') ? 'CHP' : PERMISOS_HTA.has(p) ? 'HTA' : null);

/** ¿Vale este permiso del rol con estos programas? */
export const permisoVale = (p: string, programas: Programa[] | undefined) => {
  const programa = programaDelPermiso(p);
  // Sesiones guardadas antes de los programas: todos trabajaban en HTA.
  return !programa || (programas ?? ['HTA']).includes(programa);
};
