import { Siren } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useSeveros, type CasoSevero } from '../../api/chp';
import { useComunidades } from '../../api/consultas';
import { useSesion } from '../../auth/sesion';
import { edadEnPalabras } from '../../chp/edad';
import { diagnosticos, nombreNino } from '../../chp/presentacion';
import { Boton, Cargando, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Selector, Tabla, Tarjeta, Vacio } from '../../components/ui';
import { coincide } from '../../lib/busqueda';
import { fechaDia } from '../../lib/formato';

const TIPOS = {
  aguda: { label: 'Desnutrición aguda', es: (c: CasoSevero) => c.ultimo.aguda === 'SEVERA' || c.ultimo.aguda === 'MODERADA' },
  talla: { label: 'Talla baja', es: (c: CasoSevero) => c.ultimo.cronica === 'SEVERA' || c.ultimo.cronica === 'MODERADA' },
  peso: { label: 'Bajo peso', es: (c: CasoSevero) => c.ultimo.bajoPeso === 'SEVERA' || c.ultimo.bajoPeso === 'MODERADA' },
  obesidad: { label: 'Obesidad o sobrepeso', es: (c: CasoSevero) => c.ultimo.exceso === 'OBESIDAD' || c.ultimo.exceso === 'SOBREPESO' },
  edema: { label: 'Con edema', es: (c: CasoSevero) => !!c.ultimo.edema },
} as const;
const SEGUIMIENTOS = {
  sin: { label: 'Sin seguimiento', es: (c: CasoSevero) => c.seguimientos === 0 },
  con: { label: 'Con seguimiento', es: (c: CasoSevero) => c.seguimientos > 0 },
} as const;
const EDADES = {
  menor1: { label: 'Menos de 1 año', es: (c: CasoSevero) => c.edadDias < 365 },
  '1a2': { label: 'De 1 a 2 años', es: (c: CasoSevero) => c.edadDias >= 365 && c.edadDias < 730 },
  '2a5': { label: 'De 2 a 5 años', es: (c: CasoSevero) => c.edadDias >= 730 },
} as const;
const opciones = (o: Record<string, { label: string }>) => Object.entries(o).map(([value, { label }]) => ({ value, label }));

/**
 * /chp/severos — niños cuyo último control salió severo: a estos se les hace visita de seguimiento.
 * Primero los que todavía no tienen ninguna.
 */
export function Severos() {
  const navegar = useNavigate();
  const puedeRegistrar = useSesion().tiene('chp.registrar');
  const [params, setParams] = useSearchParams();
  const batey = params.get('batey') ? Number(params.get('batey')) : undefined;
  const q = params.get('q') ?? '';
  const tipo = params.get('tipo') as keyof typeof TIPOS | null;
  const seguimiento = params.get('seguimiento') as keyof typeof SEGUIMIENTOS | null;
  const edad = params.get('edad') as keyof typeof EDADES | null;
  const comunidades = useComunidades();
  const consulta = useSeveros(batey);
  // Los filtros quedan en la dirección: al volver de la ficha del niño siguen puestos.
  const poner = (clave: string, valor: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (valor) n.set(clave, valor);
        else n.delete(clave);
        return n;
      },
      { replace: true },
    );
  const filtrando = !!(q || tipo || seguimiento || edad || batey);
  const casos = (consulta.data ?? []).filter(
    (c) =>
      (!tipo || TIPOS[tipo]?.es(c)) &&
      (!seguimiento || SEGUIMIENTOS[seguimiento]?.es(c)) &&
      (!edad || EDADES[edad]?.es(c)) &&
      coincide(q, { firstName: c.nombre, lastName: c.apellido, patientCode: c.codigo, address: [c.tutorNombre, c.tutorTelefono, c.direccion].filter(Boolean).join(' ') }),
  );
  const sinSeguimiento = casos.filter((c) => c.seguimientos === 0).length;

  return (
    <>
      <EncabezadoPagina
        titulo="Casos severos"
        descripcion={
          consulta.data
            ? consulta.data.length
              ? `${casos.length} ${casos.length === 1 ? 'niño' : 'niños'} con el último control severo${filtrando ? ` (de ${consulta.data.length})` : ''}${sinSeguimiento ? `; ${sinSeguimiento} sin ninguna visita de seguimiento` : ''}.`
              : 'Ningún niño tiene el último control severo.'
            : 'Niños con desnutrición severa u obesidad en su último control.'
        }
      />
      <Tarjeta>
        <div className="flex flex-wrap items-center gap-2 border-b border-borde p-4">
          <Entrada
            type="search"
            className="w-full sm:w-64"
            placeholder="Nombre, código o tutor"
            value={q}
            onChange={(e) => poner('q', e.target.value)}
            aria-label="Buscar"
          />
          <Selector
            className="w-auto min-w-44"
            vacio="Todos los bateyes"
            value={batey ?? ''}
            onChange={(e) => poner('batey', e.target.value)}
            opciones={(comunidades.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            aria-label="Batey"
          />
          <Selector className="w-auto min-w-44" vacio="Cualquier problema" value={tipo ?? ''} onChange={(e) => poner('tipo', e.target.value)} opciones={opciones(TIPOS)} aria-label="Problema" />
          <Selector className="w-auto min-w-40" vacio="Con y sin seguimiento" value={seguimiento ?? ''} onChange={(e) => poner('seguimiento', e.target.value)} opciones={opciones(SEGUIMIENTOS)} aria-label="Seguimiento" />
          <Selector className="w-auto min-w-36" vacio="Cualquier edad" value={edad ?? ''} onChange={(e) => poner('edad', e.target.value)} opciones={opciones(EDADES)} aria-label="Edad" />
          {filtrando && (
            <Boton variante="fantasma" onClick={() => setParams({}, { replace: true })}>
              Quitar filtros
            </Boton>
          )}
        </div>
        {consulta.isPending ? (
          <Cargando />
        ) : consulta.isError ? (
          <ErrorCarga error={consulta.error} />
        ) : casos.length === 0 ? (
          <Vacio icono={<Siren className="size-8" />} titulo={consulta.data.length ? 'Ningún caso con esos filtros' : 'Ningún caso severo'} />
        ) : (
          <Tabla columnas={['Niño', 'Último resultado', 'Detectado', 'Seguimiento', { texto: '', className: 'w-32' }]}>
            {casos.map((c) => (
              <tr key={c.id} onClick={() => navegar(`/chp/ninos/${c.id}`)} className="cursor-pointer align-top hover:bg-fondo">
                <td className="px-5 py-3">
                  <p className="font-medium whitespace-nowrap">{nombreNino(c)}</p>
                  <p className="text-xs whitespace-nowrap text-tenue">
                    <span className="font-mono">{c.codigo}</span> · {edadEnPalabras(c.edadDias)}
                    {c.tutorNombre && ` · ${c.tutorNombre}`}
                    {c.tutorTelefono && ` · ${c.tutorTelefono}`}
                  </p>
                  <p className="text-xs text-tenue">
                    {c.community.name}
                    {c.direccion && ` · Casa ${c.direccion}`}
                  </p>
                </td>
                <td className="px-5 py-3">
                  {diagnosticos(c.ultimo).map((d) => (
                    <span key={d.texto} className="block text-sm font-medium" style={{ color: d.color }}>
                      {d.texto}
                    </span>
                  ))}
                  {c.ultimo.edema && <span className="text-xs text-red-600">Edema</span>}
                </td>
                <td className="px-5 py-3 whitespace-nowrap">{fechaDia(c.detectadoEl)}</td>
                <td className="px-5 py-3 whitespace-nowrap">
                  {c.seguimientos === 0 ? (
                    <Insignia color="#dc2626">Sin seguimiento · {c.diasSinSeguimiento} días</Insignia>
                  ) : (
                    <>
                      {fechaDia(c.ultimoSeguimiento)}
                      <span className="block text-xs text-tenue">
                        {c.seguimientos} {c.seguimientos === 1 ? 'visita' : 'visitas'} · hace {c.diasSinSeguimiento} días
                      </span>
                    </>
                  )}
                </td>
                <td className="px-5 py-3 text-right">
                  {puedeRegistrar && (
                    <Boton
                      variante="secundario"
                      className="h-8 text-xs"
                      onClick={(e) => {
                        e.stopPropagation();
                        navegar(`/chp/control?nino=${c.id}&tipo=SEGUIMIENTO`);
                      }}
                    >
                      Registrar seguimiento
                    </Boton>
                  )}
                </td>
              </tr>
            ))}
          </Tabla>
        )}
      </Tarjeta>
    </>
  );
}
