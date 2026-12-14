// COPIA de hta-soft-backend/src/chp/crecimiento/clasificar.ts: no editar aquí sin cambiar también el backend
// (el servidor recalcula al guardar y su resultado es el que vale; las pruebas de chp.test.ts comparan).
/**
 * Clasificación del estado nutricional de un menor de 5 años con los puntos de corte de la OMS.
 *
 * Son cuatro problemas distintos que pueden darse a la vez (un niño puede tener talla baja y sobrepeso):
 * - desnutrición aguda (emaciación): peso/talla, perímetro braquial (6–59 meses) y edema;
 * - desnutrición crónica (retardo del crecimiento): talla/edad;
 * - bajo peso: peso/edad;
 * - exceso de peso: peso/talla (o IMC/edad si no hay peso/talla).
 * Un valor marcado como inverosímil no se clasifica (la OMS lo excluye): primero hay que revisar la medida.
 * Es un tamizaje: avisa, y quien atiende decide si refiere.
 */
import {
  DIAS_POR_MES,
  type Indicador,
  type Medicion,
  type ResultadoCrecimiento,
} from './zscore';

export type Grado = 'SEVERA' | 'MODERADA' | 'NORMAL';
export type Exceso = 'OBESIDAD' | 'SOBREPESO' | 'RIESGO_SOBREPESO' | 'NORMAL';

export interface Clasificacion {
  /** null: no se pudo evaluar (faltan medidas o el dato es inverosímil). */
  aguda: Grado | null;
  cronica: Grado | null;
  bajoPeso: Grado | null;
  exceso: Exceso | null;
  /** 0 normal · 1 vigilar (riesgo de sobrepeso) · 2 moderado · 3 severo: para ordenar y resaltar. */
  gravedad: 0 | 1 | 2 | 3;
  /** Qué llevó a cada conclusión, en palabras para el usuario. */
  motivos: string[];
}

/** Perímetro braquial en cm: por debajo, desnutrición aguda severa / moderada (OMS, 6–59 meses). */
export const BRAQUIAL_SEVERA_CM = 11.5;
export const BRAQUIAL_MODERADA_CM = 12.5;
const MESES_MINIMO_BRAQUIAL = 6;

export const NOMBRE_GRADO = {
  aguda: {
    SEVERA: 'Desnutrición aguda severa',
    MODERADA: 'Desnutrición aguda moderada',
    NORMAL: 'Sin desnutrición aguda',
  },
  cronica: {
    SEVERA: 'Talla baja severa',
    MODERADA: 'Talla baja',
    NORMAL: 'Talla adecuada',
  },
  bajoPeso: {
    SEVERA: 'Bajo peso severo',
    MODERADA: 'Bajo peso',
    NORMAL: 'Peso adecuado para la edad',
  },
} as const;
export const NOMBRE_EXCESO: Record<Exceso, string> = {
  OBESIDAD: 'Obesidad',
  SOBREPESO: 'Sobrepeso',
  RIESGO_SOBREPESO: 'Riesgo de sobrepeso',
  NORMAL: 'Sin exceso de peso',
};

const PESO_GRAVEDAD: Record<Grado, 0 | 2 | 3> = {
  NORMAL: 0,
  MODERADA: 2,
  SEVERA: 3,
};
const EXCESO_GRAVEDAD: Record<Exceso, 0 | 1 | 2 | 3> = {
  NORMAL: 0,
  RIESGO_SOBREPESO: 1,
  SOBREPESO: 2,
  OBESIDAD: 3,
};

const porDebajo = (z: number): Grado =>
  z < -3 ? 'SEVERA' : z < -2 ? 'MODERADA' : 'NORMAL';
const peor = (a: Grado | null, b: Grado | null): Grado | null => {
  if (a === null) return b;
  if (b === null) return a;
  return PESO_GRAVEDAD[a] >= PESO_GRAVEDAD[b] ? a : b;
};

export function clasificar(
  m: Pick<Medicion, 'edadDias' | 'edema' | 'perimetroBraquialCm'>,
  r: ResultadoCrecimiento,
): Clasificacion {
  const motivos: string[] = [];
  /** El z si se puede usar: calculado y no marcado como inverosímil. */
  const usable = (k: Indicador) =>
    r.z[k] !== null && !r.marcas.includes(k) ? r.z[k] : null;

  // Aguda: el peor entre edema, peso/talla y perímetro braquial.
  let aguda: Grado | null = null;
  if (m.edema) {
    aguda = 'SEVERA';
    motivos.push('Edema bilateral: desnutrición aguda severa.');
  }
  const zPt = usable('pesoTalla');
  if (zPt !== null) aguda = peor(aguda, porDebajo(zPt));
  const braquial = m.perimetroBraquialCm;
  const meses = m.edadDias / DIAS_POR_MES;
  if (
    typeof braquial === 'number' &&
    braquial > 0 &&
    meses >= MESES_MINIMO_BRAQUIAL
  ) {
    const g: Grado =
      braquial < BRAQUIAL_SEVERA_CM
        ? 'SEVERA'
        : braquial < BRAQUIAL_MODERADA_CM
          ? 'MODERADA'
          : 'NORMAL';
    if (g !== 'NORMAL')
      motivos.push(
        `Perímetro braquial de ${braquial} cm (menos de ${g === 'SEVERA' ? BRAQUIAL_SEVERA_CM : BRAQUIAL_MODERADA_CM} cm).`,
      );
    aguda = peor(aguda, g);
  }
  if (zPt !== null && zPt < -2)
    motivos.push(`Peso para la talla en ${zPt} DE.`);

  const zTe = usable('tallaEdad');
  const cronica = zTe === null ? null : porDebajo(zTe);
  if (zTe !== null && zTe < -2)
    motivos.push(`Talla para la edad en ${zTe} DE.`);

  const zPe = usable('pesoEdad');
  const bajoPeso = zPe === null ? null : porDebajo(zPe);
  if (zPe !== null && zPe < -2) motivos.push(`Peso para la edad en ${zPe} DE.`);

  // Exceso: peso/talla; si no hay (talla fuera de tabla), IMC/edad. Mismos puntos de corte (+1, +2, +3).
  const zExceso = zPt ?? usable('imcEdad');
  let exceso: Exceso | null = null;
  if (zExceso !== null && !m.edema) {
    exceso =
      zExceso > 3
        ? 'OBESIDAD'
        : zExceso > 2
          ? 'SOBREPESO'
          : zExceso > 1
            ? 'RIESGO_SOBREPESO'
            : 'NORMAL';
    if (exceso !== 'NORMAL')
      motivos.push(
        `${zPt !== null ? 'Peso para la talla' : 'IMC para la edad'} en +${zExceso} DE.`,
      );
  }

  if (r.marcas.length)
    motivos.push(
      'Hay medidas inverosímiles: revisar peso, talla y fecha de nacimiento antes de sacar conclusiones.',
    );

  const gravedad = Math.max(
    aguda ? PESO_GRAVEDAD[aguda] : 0,
    cronica ? PESO_GRAVEDAD[cronica] : 0,
    bajoPeso ? PESO_GRAVEDAD[bajoPeso] : 0,
    exceso ? EXCESO_GRAVEDAD[exceso] : 0,
  ) as Clasificacion['gravedad'];
  return { aguda, cronica, bajoPeso, exceso, gravedad, motivos };
}
