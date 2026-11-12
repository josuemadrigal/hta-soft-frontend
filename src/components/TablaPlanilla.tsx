import { Link } from 'react-router';
import type { FilaPlanilla } from '../api/tipos';
import { cn } from '../lib/formato';

export type ClavePlanilla = keyof Omit<FilaPlanilla, 'communityId' | 'batey' | 'fechas'>;

/**
 * Las columnas de la planilla de papel, en su orden y con su texto en inglés y en español (va a los donantes).
 * El papel decía "existing patients" en las columnas de medicamentos y presión; ahora cuentan a todos los
 * evaluados (nuevos incluidos), así que el título ya no dice "existing".
 */
export const COLUMNAS_PLANILLA: { clave: ClavePlanilla; en: string; es: string; grupo?: 'existentes' | 'nuevos' | 'sinEvaluar' }[] = [
  { clave: 'evaluados', en: '# of evaluated patients', es: '# de pacientes evaluados' },
  { clave: 'enPrograma', en: '# of existing patients (expected per visit)', es: '# de pacientes existentes (en el programa)' },
  { clave: 'conToma', en: '# of BP checks', es: '# de pacientes consultados' },
  { clave: 'existentesConMedicamento', en: '# of patients on HTN meds', es: '# de pacientes con medicamentos para HTN', grupo: 'existentes' },
  { clave: 'controlados', en: '# of patients on meds showing controlled BP <140/90', es: '# de pacientes con presión controlada <140/90', grupo: 'existentes' },
  { clave: 'noControlados', en: '# of patients on meds showing uncontrolled BP ≥140/90', es: '# de pacientes con presión no controlada ≥140/90', grupo: 'existentes' },
  { clave: 'datosDudosos', en: '# of patients with absent or questionable data', es: '# de pacientes con datos ausentes o cuestionables', grupo: 'existentes' },
  { clave: 'nuevos', en: '# of new patients', es: '# de pacientes nuevos', grupo: 'nuevos' },
  { clave: 'nuevosConMedicamento', en: '# of new patients placed on HTN meds', es: '# de pacientes nuevos que recibieron medicamentos para HTN', grupo: 'nuevos' },
  // No están en el papel: los que no vinieron pero se les dejaron las pastillas, y el total con medicamentos.
  { clave: 'medicamentoSinEvaluar', en: '# of patients given HTN meds without evaluation', es: '# de pacientes sin evaluar que recibieron medicamentos (no vinieron)', grupo: 'sinEvaluar' },
  { clave: 'totalConMedicamento', en: 'Total # of patients receiving HTN meds', es: '# de pacientes con medicamentos en total (evaluados + sin evaluar)', grupo: 'sinEvaluar' },
];

/** La página con los pacientes de una cifra de la planilla. */
export const enlaceCifra = (columna: ClavePlanilla, batey: number | null, desde: string, hasta: string) =>
  // Existentes no son pacientes contados: es la media alta de sus jornadas; se abren esas jornadas.
  columna === 'enPrograma'
    ? `/reportes/pacientes?fuente=ronda&columna=esperados${batey ? `&batey=${batey}` : ''}`
    : `/reportes/pacientes?fuente=planilla&columna=${columna}${batey ? `&batey=${batey}` : ''}&desde=${desde}&hasta=${hasta}`;

/** Las columnas que abren un grupo llevan una línea a la izquierda. */
const BORDE: ClavePlanilla[] = ['existentesConMedicamento', 'nuevos', 'medicamentoSinEvaluar'];

const CORTA = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short' });
const fechaDe = (s: string) => {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d);
};
/** "9 oct", "9 · 16 oct", o "5 días" si son muchas. */
export function textoFechas(fechas: string[]) {
  if (!fechas.length) return '';
  if (fechas.length > 3) return `${fechas.length} días`;
  return fechas.map((f) => CORTA.format(fechaDe(f))).join(' · ');
}

/** La planilla como en el papel: una fila por batey y las 9 columnas en el mismo orden, más las 2 de los que no vinieron. */
/** `enlace` hace que cada cifra abra la lista de sus pacientes (communityId null = el total). */
export function TablaPlanilla({ filas, total, vacio, enlace }: { filas: FilaPlanilla[]; total?: FilaPlanilla; vacio: string; enlace?: (columna: ClavePlanilla, communityId: number | null) => string }) {
  return (
    <table className="w-full min-w-[1240px] border-collapse text-sm print:min-w-0 print:text-[11px]">
      <thead>
        <tr className="border-b border-borde align-bottom">
          <th className="px-4 py-3 text-left">
            <span className="block text-xs font-semibold">Batey Name</span>
            <span className="block text-[11px] font-normal text-tenue italic">Nombre del batey</span>
          </th>
          {COLUMNAS_PLANILLA.map((c) => (
            <th key={c.clave} className={cn('w-[8%] px-3 py-3 text-right', c.grupo === 'existentes' && 'bg-fondo', c.grupo === 'nuevos' && 'bg-marca-50', c.grupo === 'sinEvaluar' && 'bg-sky-50', BORDE.includes(c.clave) && 'border-l border-borde')}>
              <span className="block text-xs leading-tight font-semibold text-balance">{c.en}</span>
              <span className="mt-1 block text-[11px] leading-tight font-normal text-balance text-tenue italic">{c.es}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-borde">
        {filas.map((f) => (
          <Fila key={f.communityId} f={f} enlace={enlace} />
        ))}
        {filas.length === 0 && (
          <tr>
            <td colSpan={COLUMNAS_PLANILLA.length + 1} className="px-5 py-10 text-center text-tenue">
              {vacio}
            </td>
          </tr>
        )}
      </tbody>
      {total && filas.length > 1 && (
        <tfoot>
          <Fila f={total} total enlace={enlace} />
        </tfoot>
      )}
    </table>
  );
}

function Fila({ f, total, enlace }: { f: FilaPlanilla; total?: boolean; enlace?: (columna: ClavePlanilla, communityId: number | null) => string }) {
  // Batey sin evaluados en el periodo (puede tener medicamentos que se dejaron sin consulta).
  const vacio = f.evaluados === 0 && !total;
  return (
    <tr className={cn(total ? 'border-t-2 border-tinta/20 bg-fondo font-semibold' : 'hover:bg-fondo/60', vacio && 'text-tenue')}>
      <td className="px-4 py-2.5 whitespace-nowrap">
        <span className="block font-medium">{f.batey}</span>
        {!total && f.fechas.length > 0 && <span className="block text-[11px] text-tenue">{textoFechas(f.fechas)}</span>}
      </td>
      {COLUMNAS_PLANILLA.map((c) => {
        const v = f[c.clave];
        // Lo que no aplica (batey sin visitas) queda en blanco, como en el papel; en el programa siempre se muestra,
        // y lo que se dejó sin evaluar, si hubo.
        const mostrar = !vacio || c.clave === 'enPrograma' || (c.grupo === 'sinEvaluar' && f.medicamentoSinEvaluar > 0);
        return (
          <td
            key={c.clave}
            className={cn(
              'tabular px-3 py-2.5 text-right',
              c.grupo === 'existentes' && 'bg-fondo/60',
              c.grupo === 'nuevos' && 'bg-marca-50/60',
              c.grupo === 'sinEvaluar' && 'bg-sky-50/60',
              BORDE.includes(c.clave) && 'border-l border-borde',
              c.clave === 'totalConMedicamento' && !vacio && 'font-medium',
              c.clave === 'noControlados' && v > 0 && !vacio && 'text-red-700',
              c.clave === 'controlados' && v > 0 && !vacio && 'text-green-700',
            )}
          >
            {!mostrar ? '' : enlace && v > 0 ? (
              <Link to={enlace(c.clave, f.communityId)} className="-mx-1.5 -my-1 rounded px-1.5 py-1 underline decoration-tinta/20 underline-offset-4 hover:bg-tinta/5 hover:decoration-tinta print:no-underline" title="Ver los pacientes">
                {v.toLocaleString('es-DO')}
              </Link>
            ) : (
              v.toLocaleString('es-DO')
            )}
          </td>
        );
      })}
    </tr>
  );
}
