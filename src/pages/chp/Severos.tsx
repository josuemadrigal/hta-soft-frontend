import { Siren } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useSeveros } from '../../api/chp';
import { useComunidades } from '../../api/consultas';
import { useSesion } from '../../auth/sesion';
import { edadEnPalabras } from '../../chp/edad';
import { diagnosticos, nombreNino } from '../../chp/presentacion';
import { Boton, Cargando, EncabezadoPagina, ErrorCarga, Insignia, Selector, Tabla, Tarjeta, Vacio } from '../../components/ui';
import { fechaDia } from '../../lib/formato';

/**
 * /chp/severos — niños cuyo último control salió severo: a estos se les hace visita de seguimiento.
 * Primero los que todavía no tienen ninguna.
 */
export function Severos() {
  const navegar = useNavigate();
  const puedeRegistrar = useSesion().tiene('chp.registrar');
  const [params, setParams] = useSearchParams();
  const batey = params.get('batey') ? Number(params.get('batey')) : undefined;
  const comunidades = useComunidades();
  const consulta = useSeveros(batey);
  const sinSeguimiento = consulta.data?.filter((c) => c.seguimientos === 0).length ?? 0;

  return (
    <>
      <EncabezadoPagina
        titulo="Casos severos"
        descripcion={
          consulta.data
            ? consulta.data.length
              ? `${consulta.data.length} ${consulta.data.length === 1 ? 'niño' : 'niños'} con el último control severo${sinSeguimiento ? `; ${sinSeguimiento} sin ninguna visita de seguimiento` : ''}.`
              : 'Ningún niño tiene el último control severo.'
            : 'Niños con desnutrición severa u obesidad en su último control.'
        }
      />
      <Tarjeta>
        <div className="border-b border-borde p-4">
          <Selector
            className="w-auto min-w-44"
            vacio="Todos los bateyes"
            value={batey ?? ''}
            onChange={(e) =>
              setParams(e.target.value ? { batey: e.target.value } : {}, {
                replace: true,
              })
            }
            opciones={(comunidades.data ?? []).map((c) => ({
              value: c.id,
              label: c.name,
            }))}
            aria-label="Batey"
          />
        </div>
        {consulta.isPending ? (
          <Cargando />
        ) : consulta.isError ? (
          <ErrorCarga error={consulta.error} />
        ) : consulta.data.length === 0 ? (
          <Vacio icono={<Siren className="size-8" />} titulo="Ningún caso severo" />
        ) : (
          <Tabla columnas={['Niño', 'Último resultado', 'Detectado', 'Seguimiento', { texto: '', className: 'w-32' }]}>
            {consulta.data.map((c) => (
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
