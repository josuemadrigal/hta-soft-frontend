import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { useComunidad, useComunidades, useUsoComunidad } from '../api/consultas';
import { crearComunidad, editarComunidad, eliminarComunidad, type UsoComunidad } from '../api/recursos';
import type { Comunidad } from '../api/tipos';
import { useSesion } from '../auth/sesion';
import { useConfirmar } from '../components/confirmar';
import { SelectorUbicacion } from '../components/Mapa';
import { Boton, Campo, Cargando, Casilla, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Selector, Tabla, Tarjeta, Vacio } from '../components/ui';
import { useVolver } from '../lib/navegacion';

export function Comunidades() {
  const consulta = useComunidades();
  const navegar = useNavigate();
  const puedeGestionar = useSesion().tiene('comunidades.gestionar');

  return (
    <>
      <EncabezadoPagina
        titulo="Bateyes"
        descripcion="Cada batey tiene su propia secuencia de códigos de paciente."
        acciones={
          puedeGestionar && (
            <Boton icono={<Plus className="size-4" />} onClick={() => navegar('/comunidades/nueva')}>
              Nuevo batey
            </Boton>
          )
        }
      />
      <Tarjeta>
        {consulta.isPending ? (
          <Cargando />
        ) : consulta.isError ? (
          <ErrorCarga error={consulta.error} />
        ) : consulta.data.length === 0 ? (
          <Vacio icono={<MapPin className="size-8" />} titulo="Sin bateyes" />
        ) : (
          <Tabla columnas={['Batey', 'Prefijo', 'Municipio', 'Provincia', 'Próximo código', 'Estado', { texto: '', className: 'w-24' }]}>
            {consulta.data.map((c) => (
              <tr key={c.id} className="hover:bg-fondo">
                <td className="px-5 py-3 font-medium">{c.name}</td>
                <td className="px-5 py-3 font-mono text-[13px]">{c.abbreviation}</td>
                <td className="px-5 py-3">{c.municipality}</td>
                <td className="px-5 py-3">{c.province}</td>
                <td className="px-5 py-3 font-mono text-[13px] text-tenue">
                  {c.abbreviation}
                  {c.sequenceCounter + 1}
                </td>
                <td className="px-5 py-3">
                  <Insignia color={c.isActive ? '#15803d' : undefined}>{c.isActive ? 'Activo' : 'Inactivo'}</Insignia>
                </td>
                <td className="px-5 py-2 text-right">
                  {puedeGestionar && (
                    <div className="flex justify-end gap-1">
                      <Boton variante="fantasma" className="h-8 px-2" aria-label={`Editar ${c.name}`} title="Editar" onClick={() => navegar(`/comunidades/${c.id}`)}>
                        <Pencil className="size-4" />
                      </Boton>
                      <Boton
                        variante="fantasma"
                        className="h-8 px-2 hover:text-red-600"
                        aria-label={`Eliminar ${c.name}`}
                        title="Eliminar y pasar sus datos a otro batey"
                        onClick={() => navegar(`/comunidades/${c.id}/eliminar`)}
                      >
                        <Trash2 className="size-4" />
                      </Boton>
                    </div>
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

/** /comunidades/nueva y /comunidades/:id */
export function ComunidadEditor() {
  const id = Number(useParams().id) || undefined;
  const consulta = useComunidad(id);
  if (id && consulta.isPending) return <Cargando />;
  if (id && !consulta.data) return <Vacio titulo="Batey no encontrado" />;
  return <FormularioComunidad comunidad={consulta.data ?? undefined} />;
}

type Datos = Omit<Comunidad, 'id'>;

function FormularioComunidad({ comunidad }: { comunidad?: Comunidad }) {
  const cliente = useQueryClient();
  const volverA = useVolver();
  const { register, handleSubmit, watch, formState } = useForm<Datos>({
    defaultValues: comunidad ?? { name: '', abbreviation: '', municipality: '', province: '', sequenceCounter: 1000, isActive: true },
  });
  const [ubicacion, setUbicacion] = useState(comunidad?.latitud != null && comunidad.longitud != null ? { lat: comunidad.latitud, lng: comunidad.longitud } : null);
  const guardar = useMutation({
    mutationFn: (d: Datos) => {
      const base = {
        name: d.name.trim(),
        municipality: d.municipality.trim(),
        province: d.province.trim(),
        isActive: d.isActive,
        latitud: ubicacion?.lat ?? null,
        longitud: ubicacion?.lng ?? null,
      };
      const prefijo = d.abbreviation.trim().toUpperCase();
      return comunidad
        ? editarComunidad(comunidad.id, prefijo !== comunidad.abbreviation ? { ...base, abbreviation: prefijo } : base)
        : crearComunidad({ ...base, abbreviation: d.abbreviation.trim().toUpperCase(), sequenceCounter: Number(d.sequenceCounter) });
    },
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ['comunidades'] });
      cliente.invalidateQueries({ queryKey: ['bateyes-indicadores'] });
      toast.success(comunidad ? 'Batey actualizado' : 'Batey creado');
      volverA('/comunidades');
    },
    onError: (e) => toast.error(e.message === 'Abbreviation already exists' ? 'Ya existe un batey con ese prefijo.' : e.message),
  });
  const e = formState.errors;
  const requerido = { required: true, validate: (v: unknown) => typeof v === 'string' && !!v.trim() };
  const [abrev, seq] = watch(['abbreviation', 'sequenceCounter']);
  const confirmar = useConfirmar();

  return (
    <>
      <EncabezadoPagina titulo={comunidad ? comunidad.name : 'Nuevo batey'} volver={{ a: '/comunidades', texto: 'Bateyes' }} />
      <form
        onSubmit={handleSubmit(async (d) => {
          const prefijo = d.abbreviation.trim().toUpperCase();
          if (
            comunidad &&
            prefijo !== comunidad.abbreviation &&
            !(await confirmar({
              titulo: `¿Cambiar el prefijo de ${comunidad.abbreviation} a ${prefijo}?`,
              mensaje: `Los códigos que ya tienen los pacientes no cambian. Los pacientes nuevos de ${comunidad.name} recibirán códigos ${prefijo}, siguiendo la numeración que ya exista con ese prefijo. A un paciente con código de otro batey se le puede regenerar desde su ficha. El cambio queda en Auditoría.`,
              confirmar: 'Cambiar prefijo',
              peligro: false,
            }))
          )
            return;
          guardar.mutate(d);
        })}
        className="max-w-2xl space-y-4"
      >
        <Tarjeta titulo="Batey">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Campo etiqueta="Nombre" error={e.name && 'Requerido'} className="sm:col-span-2">
              <Entrada {...register('name', requerido)} aria-invalid={!!e.name} />
            </Campo>
            <Campo etiqueta="Municipio" error={e.municipality && 'Requerido'}>
              <Entrada {...register('municipality', requerido)} aria-invalid={!!e.municipality} />
            </Campo>
            <Campo etiqueta="Provincia" error={e.province && 'Requerida'}>
              <Entrada {...register('province', requerido)} aria-invalid={!!e.province} />
            </Campo>
            <Campo
              etiqueta="Prefijo de códigos"
              error={e.abbreviation && 'De 2 a 6 letras o números'}
              ayuda={comunidad ? 'Si lo cambias, los códigos ya emitidos se quedan como están; los nuevos usarán este prefijo.' : 'Ej.: MG para Magdalena'}
            >
              <Entrada
                className="uppercase"
                maxLength={6}
                {...register('abbreviation', { required: true, pattern: /^[A-Za-z0-9]{2,6}$/ })}
                aria-invalid={!!e.abbreviation}
              />
            </Campo>
            {!comunidad && (
              <Campo etiqueta="Secuencia inicial" ayuda={`Primer código: ${(abrev || 'XX').toUpperCase()}${Number(seq || 0) + 1}`}>
                <Entrada type="number" min={0} {...register('sequenceCounter', { valueAsNumber: true, min: 0 })} />
              </Campo>
            )}
            <Casilla etiqueta="Activo (aparece en la jornada y en los formularios)" className="sm:col-span-2" {...register('isActive')} />
          </div>
        </Tarjeta>
        <Tarjeta
          titulo="Ubicación en el mapa"
          accion={
            ubicacion ? (
              <button type="button" onClick={() => setUbicacion(null)} className="text-xs text-tenue hover:text-red-600">
                Quitar ubicación
              </button>
            ) : (
              <span className="text-xs text-tenue">Toca el mapa donde está el batey</span>
            )
          }
        >
          <div className="p-3">
            <SelectorUbicacion valor={ubicacion} alCambiar={setUbicacion} />
          </div>
          <p className="border-t border-borde px-5 py-2.5 text-xs text-tenue">
            {ubicacion ? `${ubicacion.lat}, ${ubicacion.lng} · toca otro punto para moverlo` : 'Sin ubicación: no aparece en el mapa de bateyes.'}
          </p>
        </Tarjeta>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={() => volverA('/comunidades')}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={guardar.isPending}>
            {comunidad ? 'Guardar cambios' : 'Crear batey'}
          </Boton>
        </div>
      </form>
    </>
  );
}

const PARTES: { clave: keyof Omit<UsoComunidad, 'total'>; uno: string; varios: string }[] = [
  { clave: 'pacientes', uno: 'Paciente', varios: 'Pacientes' },
  { clave: 'ninos', uno: 'Niño de CHP', varios: 'Niños de CHP' },
  { clave: 'jornadas', uno: 'Jornada', varios: 'Jornadas' },
  { clave: 'inasistencias', uno: 'Ausencia («no vino») de HTA', varios: 'Ausencias («no vino») de HTA' },
  { clave: 'inasistenciasChp', uno: 'Ausencia («no vino») de CHP', varios: 'Ausencias («no vino») de CHP' },
  { clave: 'metas', uno: 'Meta', varios: 'Metas' },
  { clave: 'diasHistoricos', uno: 'Día del formulario histórico de CHP', varios: 'Días del formulario histórico de CHP' },
  { clave: 'actividades', uno: 'Actividad del calendario', varios: 'Actividades del calendario' },
];

/** /comunidades/:id/eliminar — elimina el batey y pasa todo lo suyo al batey que se elija. */
export function EliminarComunidad() {
  const id = Number(useParams().id);
  const comunidad = useComunidad(id);
  const uso = useUsoComunidad(id);
  const bateyes = useComunidades();
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const confirmar = useConfirmar();
  const [destinoId, setDestinoId] = useState<number | ''>('');

  const eliminar = useMutation({
    mutationFn: () => eliminarComunidad(id, destinoId || undefined),
    onSuccess: (r) => {
      cliente.invalidateQueries({ queryKey: ['comunidades'] });
      cliente.invalidateQueries({ queryKey: ['bateyes-indicadores'] });
      cliente.invalidateQueries({ queryKey: ['pacientes'] });
      cliente.invalidateQueries({ queryKey: ['chp-ninos'] });
      toast.success(r.destino ? `${r.eliminado} eliminado. Sus datos ahora están en ${r.destino}.` : `${r.eliminado} eliminado.`);
      navegar('/comunidades', { replace: true });
    },
    onError: (e) => toast.error(e.message),
  });

  if (comunidad.isPending || uso.isPending || bateyes.isPending) return <Cargando />;
  if (comunidad.isError || uso.isError) return <ErrorCarga error={comunidad.error ?? uso.error} />;
  if (!comunidad.data) return <Vacio titulo="Batey no encontrado" />;
  const c = comunidad.data;
  const u = uso.data;
  const otros = (bateyes.data ?? []).filter((b) => b.id !== id);
  const destino = otros.find((b) => b.id === destinoId);
  const partes = PARTES.filter((p) => u[p.clave] > 0);
  const necesitaDestino = u.total > 0;
  const prefijoDistinto = destino && destino.abbreviation !== c.abbreviation;

  const enviar = async () => {
    const ok = await confirmar({
      titulo: `¿Eliminar ${c.name}?`,
      mensaje: destino
        ? `Todo lo de ${c.name} pasa a ${destino.name} y ${c.name} deja de existir. No se puede deshacer desde la app; el cambio queda en Auditoría.`
        : `${c.name} no tiene datos y deja de existir. El cambio queda en Auditoría.`,
      confirmar: 'Eliminar batey',
      peligro: true,
    });
    if (ok) eliminar.mutate();
  };

  return (
    <>
      <EncabezadoPagina titulo={`Eliminar ${c.name}`} volver={{ a: '/comunidades', texto: 'Bateyes' }} />
      <div className="max-w-2xl space-y-4">
        <Tarjeta titulo="Lo que tiene este batey">
          {partes.length === 0 ? (
            <p className="p-5 text-sm text-tenue">No tiene pacientes, niños, jornadas ni otros datos. Se puede eliminar sin pasar nada a otro batey.</p>
          ) : (
            <ul className="divide-y divide-borde">
              {partes.map((p) => (
                <li key={p.clave} className="flex items-baseline justify-between gap-4 px-5 py-2.5 text-sm">
                  <span>{u[p.clave] === 1 ? p.uno : p.varios}</span>
                  <span className="tabular font-medium">{u[p.clave].toLocaleString('es-DO')}</span>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        {necesitaDestino && (
          <Tarjeta titulo="¿A qué batey pasan?">
            <div className="space-y-3 p-5">
              <Campo etiqueta="Batey destino">
                <Selector
                  vacio="Elige el batey"
                  value={destinoId}
                  onChange={(e) => setDestinoId(e.target.value ? Number(e.target.value) : '')}
                  opciones={otros.map((b) => ({ value: b.id, label: `${b.name} (${b.abbreviation})${b.isActive ? '' : ' · inactivo'}` }))}
                  aria-label="Batey destino"
                />
              </Campo>
              {destino && (
                <p className="flex flex-wrap items-center gap-2 rounded-lg bg-fondo px-3 py-2 text-sm">
                  <span className="font-medium">{c.name}</span>
                  <ArrowRight className="size-4 text-tenue" />
                  <span className="font-medium">{destino.name}</span>
                </p>
              )}
              <ul className="list-disc space-y-1 pl-5 text-sm text-tenue">
                <li>Los pacientes conservan su código ({c.abbreviation}…).{prefijoDistinto && ` Los nuevos de ${destino.name} seguirán con ${destino.abbreviation}.`}</li>
                <li>Las jornadas, visitas y cifras pasadas quedan contadas en el batey destino.</li>
                {u.metas > 0 && <li>Si los dos tienen meta del mismo indicador y año, queda la del batey destino.</li>}
              </ul>
            </div>
          </Tarjeta>
        )}

        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={() => navegar('/comunidades')}>
            Cancelar
          </Boton>
          <Boton variante="peligro" icono={<Trash2 className="size-4" />} disabled={necesitaDestino && !destino} cargando={eliminar.isPending} onClick={enviar}>
            {destino ? `Eliminar y pasar a ${destino.name}` : 'Eliminar batey'}
          </Boton>
        </div>
      </div>
    </>
  );
}
