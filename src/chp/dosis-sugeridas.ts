// COPIA de hta-soft-backend/src/chp/dosis-sugeridas.ts: no editar aquí sin cambiar también el backend
// (el servidor recalcula al guardar y su resultado es el que vale; las pruebas de chp.test.ts comparan).
/**
 * Dosis que el control de CHP sugiere según la edad (recomendaciones de la OMS). Es una ayuda: quien
 * atiende puede cambiarla o no darla. Puro, para usarlo igual en el frontend.
 *
 * - Desparasitante (albendazol): desde los 12 meses. 200 mg de 12 a 23 meses; 400 mg desde los 24.
 * - Vitamina A (la de Vitamin Angels): 100 000 UI de 6 a 11 meses; 200 000 UI de 12 a 59 meses.
 * Las dos se dan una vez por ronda (cada 6 meses). Si ya se dio hace menos de DIAS_MINIMOS_ENTRE_DOSIS,
 * se avisa en lugar de sugerirla.
 * - Multivitamina para 30 días: en cada jornada, desde los 6 meses (la fundación se la da a todos los
 *   evaluados). No se repite si se dio hace menos de DIAS_MINIMOS_MULTIVITAMINA.
 * La asistencia especial (SUPLEMENTO) no se sugiere: la decide quien atiende.
 */
import { DIAS_POR_MES } from './crecimiento/zscore';

export type UsoChp = 'DESPARASITANTE' | 'VITAMINA_A' | 'MULTIVITAMINA' | 'SUPLEMENTO';

/** La OMS pide al menos 4 meses entre dosis de vitamina A; se usa lo mismo para el desparasitante. */
export const DIAS_MINIMOS_ENTRE_DOSIS = 120;
/** La multivitamina dura 30 días. */
export const DIAS_MINIMOS_MULTIVITAMINA = 30;

export interface Sugerencia {
  uso: Exclude<UsoChp, 'SUPLEMENTO'>;
  /** Si le toca hoy. */
  toca: boolean;
  /** "400 mg", "200 000 UI" (null si no aplica por la edad). */
  dosisTexto: string | null;
  /** Por qué sí o por qué no, en palabras. */
  motivo: string;
}

export function sugerirDosis(edadDias: number, ultimas: Partial<Record<UsoChp, number>>): Sugerencia[] {
  const meses = edadDias / DIAS_POR_MES;
  const reciente = (uso: UsoChp) => {
    const hace = ultimas[uso];
    const minimo = uso === 'MULTIVITAMINA' ? DIAS_MINIMOS_MULTIVITAMINA : DIAS_MINIMOS_ENTRE_DOSIS;
    return hace !== undefined && hace < minimo ? hace : null;
  };
  const una = (uso: Sugerencia['uso'], dosisTexto: string | null, motivoEdad: string | null): Sugerencia => {
    if (!dosisTexto) return { uso, toca: false, dosisTexto: null, motivo: motivoEdad ?? '' };
    const hace = reciente(uso);
    if (hace !== null) return { uso, toca: false, dosisTexto, motivo: `Ya la recibió hace ${hace} ${hace === 1 ? 'día' : 'días'}` };
    return { uso, toca: true, dosisTexto, motivo: uso === 'MULTIVITAMINA' ? 'Para los próximos 30 días' : 'Le toca en esta ronda' };
  };
  const desparasitante = meses < 12 ? una('DESPARASITANTE', null, 'Desde los 12 meses') : una('DESPARASITANTE', meses < 24 ? '200 mg' : '400 mg', null);
  const vitaminaA = meses < 6 ? una('VITAMINA_A', null, 'Desde los 6 meses') : una('VITAMINA_A', meses < 12 ? '100 000 UI' : '200 000 UI', null);
  const multivitamina = meses < 6 ? una('MULTIVITAMINA', null, 'Desde los 6 meses') : una('MULTIVITAMINA', '30 días', null);
  return [desparasitante, vitaminaA, multivitamina];
}
