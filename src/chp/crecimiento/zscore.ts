// COPIA de hta-soft-backend/src/chp/crecimiento/zscore.ts: no editar aquí sin cambiar también el backend
// (el servidor recalcula al guardar y su resultado es el que vale; las pruebas de chp.test.ts comparan).
/**
 * Z-scores de crecimiento infantil (0–5 años) según los Patrones de Crecimiento Infantil de la OMS (2006).
 *
 * Replica las reglas de WHO Anthro y de su sucesor, el paquete de R "anthro" de la OMS
 * (github.com/WorldHealthOrganization/anthro, R/z-score*.R):
 * - edad en días enteros; válido de 0 a 1826 días (menos de 60 meses);
 * - talla: hasta 730 días se mide acostado (longitud), desde 731 de pie. Si se midió de la otra forma
 *   se corrige ±0,7 cm. De pie antes de los 9 meses no se acepta: se toma como sin posición, sin corregir;
 * - peso/talla: tabla de longitud (45–110 cm) hasta 730 días y de talla (65–120 cm) desde 731, con
 *   interpolación lineal entre filas de 0,1 cm;
 * - fórmula LMS z = ((X/M)^L − 1)/(L·S). Peso/edad, peso/talla, IMC/edad y braquial/edad usan además la
 *   corrección de la OMS más allá de ±3 DE; talla/edad y cefálico/edad no;
 * - con edema no se calculan los indicadores que usan el peso;
 * - todo se redondea a 2 decimales;
 * - marcas de dato inverosímil: talla/edad |z| > 6; peso/edad z < −6 o > 5; el resto |z| > 5.
 *
 * Este archivo es puro (sin base ni Nest) para poder copiarlo al frontend y calcular sin internet.
 */
import LMS from './lms-oms.json';

export type Sexo = 'M' | 'F';
export type Posicion = 'ACOSTADO' | 'DE_PIE';
export type Indicador =
  | 'pesoEdad'
  | 'tallaEdad'
  | 'pesoTalla'
  | 'imcEdad'
  | 'cefalicoEdad'
  | 'braquialEdad';

export interface Medicion {
  sexo: Sexo;
  /** Edad en días cumplidos el día del control (ver edadEnDias). */
  edadDias: number;
  pesoKg?: number | null;
  tallaCm?: number | null;
  /** Cómo se midió la talla; sin dato no se corrige. */
  posicion?: Posicion | null;
  edema?: boolean;
  perimetroCefalicoCm?: number | null;
  perimetroBraquialCm?: number | null;
}

export interface ResultadoCrecimiento {
  /** Talla tras la corrección de ±0,7 cm (la que se usa en talla/edad, peso/talla e IMC). */
  tallaCorregidaCm: number | null;
  imc: number | null;
  z: Record<Indicador, number | null>;
  /** Indicadores con un valor biológicamente inverosímil: revisar la medida o la fecha de nacimiento. */
  marcas: Indicador[];
  /** Por qué falta algún resultado o qué se corrigió, en palabras para el usuario. */
  avisos: string[];
}

/** Días por mes que usa la OMS para pasar de días a meses. */
export const DIAS_POR_MES = 30.4375;
/** Último día con tabla: 1826 días = 59,99 meses. */
export const EDAD_MAXIMA_DIAS = 1826;
/** Desde aquí se mide de pie (24 meses). */
const DIAS_DE_PIE = 731;
/** De pie antes de los 9 meses no se acepta. */
const MESES_MINIMO_DE_PIE = 9;
/** Versión de las tablas y reglas: se guarda con cada resultado por si algún día cambian. */
export const VERSION_CALCULO = 'oms-2006/anthro-1';

type Tabla = { inicio: number; paso: number; M: number[][]; F: number[][] };
const TABLAS = (LMS as { tablas: Record<string, Tabla> }).tablas;

const UMBRAL_MARCA: Record<Indicador, [number, number]> = {
  tallaEdad: [-6, 6],
  pesoEdad: [-6, 5],
  pesoTalla: [-5, 5],
  imcEdad: [-5, 5],
  cefalicoEdad: [-5, 5],
  braquialEdad: [-5, 5],
};

const redondear = (x: number) => Math.round(x * 100) / 100;
/** Solo quita el ruido de la coma flotante (60 + 0,7 = 60,70000000000000284). */
const limpiar = (x: number) => Math.round(x * 1e6) / 1e6;

/** z sin corrección. */
export function zLms(y: number, [l, m, s]: number[]) {
  return l === 0 ? Math.log(y / m) / s : ((y / m) ** l - 1) / (l * s);
}

/** El valor que corresponde a un z dado (las líneas de −3…+3 DE de las curvas). */
export function valorDeZ(z: number, [l, m, s]: number[]) {
  return l === 0 ? m * Math.exp(s * z) : m * (1 + l * s * z) ** (1 / l);
}

/** z con la corrección de la OMS más allá de ±3 DE (la distancia entre 2 y 3 DE se usa como unidad). */
export function zLmsCorregido(y: number, lms: number[]) {
  const z = zLms(y, lms);
  if (z > 3) {
    const sd3 = valorDeZ(3, lms);
    return 3 + (y - sd3) / (sd3 - valorDeZ(2, lms));
  }
  if (z < -3) {
    const sd3 = valorDeZ(-3, lms);
    return -3 + (y - sd3) / (valorDeZ(-2, lms) - sd3);
  }
  return z;
}

/** Fila de una tabla por edad en días (null fuera de la tabla). */
function porEdad(tabla: Tabla, sexo: Sexo, dias: number): number[] | null {
  return tabla[sexo][dias - tabla.inicio] ?? null;
}

/** L, M y S para una talla, interpolando entre las filas de 0,1 cm como WHO Anthro (null fuera de la tabla). */
export function porTalla(tabla: Tabla, sexo: Sexo, tallaCm: number) {
  const serie = tabla[sexo];
  const pos = (tallaCm - tabla.inicio) / tabla.paso;
  // Tolerancia para que 72.3 no quede como 72.29999… por la coma flotante.
  const abajo = Math.floor(pos + 1e-9);
  const fraccion = Math.max(0, pos - abajo);
  if (abajo < 0 || abajo >= serie.length) return null;
  if (fraccion < 1e-9) return serie[abajo];
  const arriba = serie[abajo + 1];
  if (!arriba) return null;
  return serie[abajo].map((v, i) => v + fraccion * (arriba[i] - v));
}

const positivo = (x: number | null | undefined): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x > 0;

/**
 * Edad en días cumplidos el día del control. La fecha de nacimiento es un día (sin hora); la del control
 * se toma en hora de República Dominicana (UTC−4), como el resto de la app.
 */
export function edadEnDias(nacimiento: Date | string, control: Date | string) {
  const n =
    typeof nacimiento === 'string'
      ? new Date(`${nacimiento.slice(0, 10)}T00:00:00Z`)
      : nacimiento;
  const c = new Date(
    (typeof control === 'string' ? new Date(control) : control).getTime() -
      4 * 3_600_000,
  );
  const diaN = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  const diaC = Date.UTC(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate());
  return Math.round((diaC - diaN) / 86_400_000);
}

export function calcularCrecimiento(m: Medicion): ResultadoCrecimiento {
  const z: Record<Indicador, number | null> = {
    pesoEdad: null,
    tallaEdad: null,
    pesoTalla: null,
    imcEdad: null,
    cefalicoEdad: null,
    braquialEdad: null,
  };
  const avisos: string[] = [];
  const vacio = (aviso: string): ResultadoCrecimiento => ({
    tallaCorregidaCm: null,
    imc: null,
    z,
    marcas: [],
    avisos: [aviso],
  });

  if (m.sexo !== 'M' && m.sexo !== 'F')
    return vacio(
      'Las tablas de la OMS son por sexo: sin sexo no se puede calcular.',
    );
  const dias = m.edadDias;
  if (!Number.isInteger(dias) || dias < 0)
    return vacio(
      'La fecha del control es anterior al nacimiento: revisar la fecha de nacimiento.',
    );
  if (dias > EDAD_MAXIMA_DIAS)
    return vacio(
      'Tiene 5 años o más: los patrones de la OMS para menores de 5 años no aplican.',
    );

  // Posición: de pie antes de los 9 meses no vale (se toma como sin dato, como hace WHO Anthro).
  let posicion = m.posicion ?? null;
  if (posicion === 'DE_PIE' && dias / DIAS_POR_MES < MESES_MINIMO_DE_PIE) {
    posicion = null;
    avisos.push(
      'Antes de los 9 meses se mide acostado: la talla de pie no se corrigió.',
    );
  }
  let talla: number | null = positivo(m.tallaCm) ? m.tallaCm : null;
  if (talla !== null && dias < DIAS_DE_PIE && posicion === 'DE_PIE') {
    talla = limpiar(talla + 0.7);
    avisos.push('Menor de 2 años medido de pie: se sumaron 0,7 cm.');
  } else if (talla !== null && dias >= DIAS_DE_PIE && posicion === 'ACOSTADO') {
    talla = limpiar(talla - 0.7);
    avisos.push('De 2 años o más medido acostado: se restaron 0,7 cm.');
  }

  const peso = positivo(m.pesoKg) ? m.pesoKg : null;
  const edema = m.edema === true;
  if (edema && peso !== null)
    avisos.push(
      'Con edema el peso no refleja el estado nutricional: no se calculan los indicadores con peso.',
    );
  const imc =
    peso !== null && talla !== null ? peso / (talla / 100) ** 2 : null;

  // Las tablas por edad cubren 0–1826 días (ya comprobado arriba); solo la braquial empieza a los 91.
  const fila = (t: 'tallaEdad' | 'pesoEdad' | 'imcEdad' | 'cefalicoEdad') =>
    porEdad(TABLAS[t], m.sexo, dias) as number[];
  if (talla !== null) z.tallaEdad = redondear(zLms(talla, fila('tallaEdad')));
  if (peso !== null && !edema) {
    z.pesoEdad = redondear(zLmsCorregido(peso, fila('pesoEdad')));
    if (imc !== null)
      z.imcEdad = redondear(zLmsCorregido(imc, fila('imcEdad')));
    if (talla !== null) {
      const tabla = dias < DIAS_DE_PIE ? TABLAS.pesoLongitud : TABLAS.pesoTalla;
      const lms = porTalla(tabla, m.sexo, talla);
      if (lms) z.pesoTalla = redondear(zLmsCorregido(peso, lms));
      else {
        const fin = tabla.inicio + (tabla[m.sexo].length - 1) * tabla.paso;
        avisos.push(
          `Peso para la talla: la tabla de la OMS va de ${tabla.inicio} a ${fin} cm a esta edad.`,
        );
      }
    }
  }
  if (positivo(m.perimetroCefalicoCm))
    z.cefalicoEdad = redondear(
      zLms(m.perimetroCefalicoCm, fila('cefalicoEdad')),
    );
  if (positivo(m.perimetroBraquialCm)) {
    const lms = porEdad(TABLAS.braquialEdad, m.sexo, dias);
    if (lms)
      z.braquialEdad = redondear(zLmsCorregido(m.perimetroBraquialCm, lms));
    else
      avisos.push(
        'El perímetro braquial para la edad se evalúa desde los 3 meses.',
      );
  }

  const marcas = (Object.keys(z) as Indicador[]).filter((k) => {
    const v = z[k];
    return v !== null && (v < UMBRAL_MARCA[k][0] || v > UMBRAL_MARCA[k][1]);
  });
  return {
    tallaCorregidaCm: talla,
    imc: imc === null ? null : redondear(imc),
    z,
    marcas,
    avisos,
  };
}

/** Las líneas de −3, −2, 0, +2 y +3 DE de un indicador por edad, para dibujar la curva (cada `cada` días). */
export function curvaPorEdad(
  indicador: Exclude<Indicador, 'pesoTalla'>,
  sexo: Sexo,
  cada = 30,
) {
  const tabla = TABLAS[indicador];
  const puntos: {
    dias: number;
    menos3: number;
    menos2: number;
    mediana: number;
    mas2: number;
    mas3: number;
  }[] = [];
  for (let k = 0; k < tabla[sexo].length; k += cada) {
    const lms = tabla[sexo][k];
    const v = (zz: number) => Math.round(valorDeZ(zz, lms) * 100) / 100;
    puntos.push({
      dias: tabla.inicio + k,
      menos3: v(-3),
      menos2: v(-2),
      mediana: v(0),
      mas2: v(2),
      mas3: v(3),
    });
  }
  return puntos;
}
