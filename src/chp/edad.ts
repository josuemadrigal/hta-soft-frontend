// COPIA de hta-soft-backend/src/chp/edad.ts: no editar aquí sin cambiar también el backend
// (el servidor recalcula al guardar y su resultado es el que vale; las pruebas de chp.test.ts comparan).
/**
 * Edad y fecha de nacimiento de los niños de CHP. Puro (sin base) para usarlo igual en el frontend.
 */
import { DIAS_POR_MES, EDAD_MAXIMA_DIAS, edadEnDias } from './crecimiento/zscore';

/** Menos de 2 años: la edad aproximada se pide en meses, porque un año de error cambia todo. */
export const MESES_MINIMO_EDAD_EN_ANIOS = 24;

/**
 * Fecha de nacimiento estimada a partir de la edad que dijo el tutor ese día.
 * - Con meses ("tiene 8 meses"): a la mitad de ese mes de vida (8,5 meses antes).
 * - Solo con años ("tiene 3 años"): a la mitad de ese año de vida (3 años y 6 meses antes).
 * Devuelve YYYY-MM-DD y la edad dicha en meses (lo que se guarda en edadDichaMeses).
 */
export function fechaDesdeEdad(edad: { anios?: number | null; meses?: number | null }, dichaEn: string) {
  const anios = edad.anios ?? 0;
  const conMeses = edad.meses !== undefined && edad.meses !== null;
  const meses = anios * 12 + (conMeses ? edad.meses! : 0);
  if (!conMeses && meses < MESES_MINIMO_EDAD_EN_ANIOS) throw new Error('A los menores de 2 años hay que preguntarles la edad en meses');
  const mitad = conMeses ? 0.5 : 6;
  const dias = Math.round((meses + mitad) * DIAS_POR_MES);
  const base = new Date(`${dichaEn.slice(0, 10)}T00:00:00Z`);
  const fecha = new Date(base.getTime() - dias * 86_400_000).toISOString().slice(0, 10);
  return { fechaNacimiento: fecha, edadDichaMeses: meses };
}

/** "1 año y 3 meses", "8 meses", "15 días". */
export function edadEnPalabras(dias: number) {
  if (dias < 31) return `${dias} ${dias === 1 ? 'día' : 'días'}`;
  const meses = Math.floor(dias / DIAS_POR_MES);
  if (meses < 24) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  const a = Math.floor(meses / 12);
  const m = meses % 12;
  return `${a} años${m ? ` y ${m} ${m === 1 ? 'mes' : 'meses'}` : ''}`;
}

/** Cumplió 5 años: sale del programa (egreso por edad, no abandono). */
export const cumplioCinco = (fechaNacimiento: Date | string, hoy: Date | string = new Date()) => edadEnDias(fechaNacimiento, hoy) > EDAD_MAXIMA_DIAS;
