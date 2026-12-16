import type { ControlChp } from '../api/chp';
import { NOMBRE_EXCESO, NOMBRE_GRADO } from './crecimiento/clasificar';

/** Gravedad del control: 0 normal · 1 vigilar · 2 moderado · 3 severo. */
export const GRAVEDAD: Record<number, { texto: string; color: string }> = {
  0: { texto: 'Normal', color: '#15803d' },
  1: { texto: 'Vigilar', color: '#a16207' },
  2: { texto: 'Moderado', color: '#c2410c' },
  3: { texto: 'Severo', color: '#dc2626' },
};

/** Color de un puntaje z (desnutrición por debajo; exceso solo en peso/talla e IMC). */
export function colorZ(z: number | null | undefined, conExceso = false) {
  if (z === null || z === undefined) return undefined;
  if (z < -3) return '#dc2626';
  if (z < -2) return '#c2410c';
  if (conExceso && z > 3) return '#dc2626';
  if (conExceso && z > 2) return '#c2410c';
  if (conExceso && z > 1) return '#a16207';
  return '#15803d';
}

export const textoZ = (z: number | null | undefined) => (z === null || z === undefined ? '—' : `${z > 0 ? '+' : ''}${z.toFixed(2)}`);

/** Lo que dice el control en palabras: solo lo que no es normal; si todo es normal, "Crecimiento normal". */
export function diagnosticos(c: Pick<ControlChp, 'aguda' | 'cronica' | 'bajoPeso' | 'exceso'>) {
  const d: { texto: string; color: string }[] = [];
  const grado = (g: ControlChp['aguda'], nombres: Record<'SEVERA' | 'MODERADA' | 'NORMAL', string>) => {
    if (g === 'SEVERA') d.push({ texto: nombres.SEVERA, color: '#dc2626' });
    if (g === 'MODERADA') d.push({ texto: nombres.MODERADA, color: '#c2410c' });
  };
  grado(c.aguda, NOMBRE_GRADO.aguda);
  grado(c.cronica, NOMBRE_GRADO.cronica);
  grado(c.bajoPeso, NOMBRE_GRADO.bajoPeso);
  if (c.exceso && c.exceso !== 'NORMAL')
    d.push({
      texto: NOMBRE_EXCESO[c.exceso],
      color: c.exceso === 'RIESGO_SOBREPESO' ? '#a16207' : c.exceso === 'SOBREPESO' ? '#c2410c' : '#dc2626',
    });
  const evaluado = [c.aguda, c.cronica, c.bajoPeso, c.exceso].some((x) => x !== null);
  if (!d.length) d.push(evaluado ? { texto: 'Crecimiento normal', color: '#15803d' } : { texto: 'Sin evaluar', color: '#6b665e' });
  return d;
}

export const NOMBRE_INDICADOR: Record<string, string> = {
  pesoEdad: 'Peso para la edad',
  tallaEdad: 'Talla para la edad',
  pesoTalla: 'Peso para la talla',
  imcEdad: 'IMC para la edad',
  cefalicoEdad: 'Perímetro cefálico',
  braquialEdad: 'Perímetro braquial',
};

/** "Ana Pérez" */
export const nombreNino = (n: { nombre: string; apellido: string }) => `${n.nombre} ${n.apellido}`.trim();
