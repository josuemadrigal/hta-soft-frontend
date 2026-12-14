import { describe, expect, it } from 'vitest';
import { permisoVale } from '../auth/programas';
import { clasificar } from './crecimiento/clasificar';
import { calcularCrecimiento } from './crecimiento/zscore';
import { sugerirDosis } from './dosis-sugeridas';
import { fechaDesdeEdad } from './edad';

/**
 * El cálculo de crecimiento es una copia del backend (que es el que guarda el resultado). Estas pruebas
 * repiten casos del backend: si alguien cambia una copia y no la otra, fallan.
 */
describe('crecimiento OMS (copia del backend)', () => {
  it('peso/edad: niña de 1522 días con 17 kg → 0,24 (paquete anthro de la OMS)', () => {
    expect(calcularCrecimiento({ sexo: 'F', edadDias: 1522, pesoKg: 17 }).z.pesoEdad).toBe(0.24);
  });
  it('talla/edad: niño de 987 días acostado con 72,86 cm → −6,09 y marcado', () => {
    const r = calcularCrecimiento({ sexo: 'M', edadDias: 987, tallaCm: 72.86, posicion: 'ACOSTADO' });
    expect(r.tallaCorregidaCm).toBeCloseTo(72.16, 6);
    expect(r.z.tallaEdad).toBe(-6.09);
    expect(r.marcas).toContain('tallaEdad');
  });
  it('edema: desnutrición aguda severa, sin indicadores de peso', () => {
    const m = { sexo: 'M' as const, edadDias: 400, pesoKg: 8, tallaCm: 74, posicion: 'ACOSTADO' as const, edema: true };
    const r = calcularCrecimiento(m);
    expect(r.z.pesoEdad).toBeNull();
    expect(clasificar(m, r)).toMatchObject({ aguda: 'SEVERA', gravedad: 3 });
  });
});

describe('edad aproximada y dosis', () => {
  it('3 años dichos el 15/06/2026 → nacido alrededor del 15/12/2022', () => {
    expect(fechaDesdeEdad({ anios: 3 }, '2026-06-15').fechaNacimiento).toBe('2022-12-15');
  });
  it('a los menores de 2 años hay que preguntarles los meses', () => {
    expect(() => fechaDesdeEdad({ anios: 1 }, '2026-06-15')).toThrow('meses');
  });
  it('albendazol 200 mg al año y medio; vitamina A no si la recibió hace 30 días', () => {
    const s = sugerirDosis(548, { VITAMINA_A: 30 });
    expect(s.find((x) => x.uso === 'DESPARASITANTE')).toMatchObject({ toca: true, dosisTexto: '200 mg' });
    expect(s.find((x) => x.uso === 'VITAMINA_A')).toMatchObject({ toca: false });
  });
});

describe('permisos por programa', () => {
  it('un permiso de CHP solo vale con el programa CHP; los comunes siempre', () => {
    expect(permisoVale('chp.ver', ['HTA'])).toBe(false);
    expect(permisoVale('chp.ver', ['CHP'])).toBe(true);
    expect(permisoVale('pacientes.ver', ['CHP'])).toBe(false);
    expect(permisoVale('inventario.gestionar', ['CHP'])).toBe(true);
    // Sesión guardada antes de los programas: HTA.
    expect(permisoVale('pacientes.ver', undefined)).toBe(true);
  });
});
