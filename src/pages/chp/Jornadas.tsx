import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, CheckCircle2, CloudDownload, Lock, MessagesSquare, Pencil, RotateCcw, Ruler, Search, Tent, Undo2, UserPlus, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  cancelarJornadaChp,
  cerrarJornadaChp,
  crearJornadaChp,
  descargarNinosDeBatey,
  editarJornadaChp,
  guardarCharlaChp,
  marcarNoVinoChp,
  obtenerJornadaChp,
  quitarNoVinoChp,
  reabrirJornadaChp,
  useBateyesChp,
  useJornadaChp,
  useJornadasChp,
  useResponsablesChp,
  type CharlaChp,
  type DatosControl,
  type DetalleJornadaChp,
  type JornadaChp,
  type NinoDeJornada,
  type TotalesJornadaChp,
} from '../../api/chp';
import { useComunidades } from '../../api/consultas';
import type { EstadoJornada, MotivoInasistencia } from '../../api/tipos';
import { useSesion } from '../../auth/sesion';
import { edadEnPalabras } from '../../chp/edad';
import { diagnosticos, GRAVEDAD, nombreNino } from '../../chp/presentacion';
import { useConfirmar } from '../../components/confirmar';
import { AreaTexto, Boton, Campo, Cargando, Casilla, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Segmentos, Selector, Tabla, Tarjeta, Vacio } from '../../components/ui';
import { SelectorFecha } from '../../components/SelectorFecha';
import { CalendarioMes, useMesDelCalendario } from '../../components/CalendarioMes';
import { Periodo } from '../../components/Periodo';
import { coincide } from '../../lib/busqueda';
import { MOTIVOS_INASISTENCIA } from '../../lib/etiquetas';
import { cn, fechaYHora, nombreCompleto } from '../../lib/formato';
import { agregarPendiente, esFaltaDeConexion, nuevoId, usePendientes } from '../../offline/cola';
import { useEnLinea } from '../../offline/datos';
import { diaJornada, FechaCaja, hoyYmd } from '../Jornadas';

const ESTADOS: Record<EstadoJornada, { texto: string; color: string }> = {
  PLANIFICADA: { texto: 'Planificada', color: '#a16207' },
  CERRADA: { texto: 'Cerrada', color: '#15803d' },
  CANCELADA: { texto: 'Cancelada', color: '#6b665e' },
};

function refrescar(cliente: ReturnType<typeof useQueryClient>) {
  for (const k of ['chp-jornadas', 'chp-jornada', 'chp-bateyes']) void cliente.invalidateQueries({ queryKey: [k] });
}

/* ───────────── /chp/jornadas ───────────── */

/** Las jornadas de CHP: una por batey cada ronda (semestre). */
type VistaJornadas = 'resumen' | 'calendario' | 'todas';
const VISTAS: { value: VistaJornadas; label: string }[] = [
  { value: 'resumen', label: 'Resumen' },
  { value: 'calendario', label: 'Calendario' },
  { value: 'todas', label: 'Todas' },
];

export function JornadasChp() {
  const navegar = useNavigate();
  const puedePlanificar = useSesion().tiene('chp.jornadas');
  const [params, setParams] = useSearchParams();
  const vista = (VISTAS.find((v) => v.value === params.get('vista'))?.value ?? 'resumen') as VistaJornadas;
  const encabezado = (
    <EncabezadoPagina
      titulo="Jornadas de CHP"
      descripcion="Cada batey se visita una vez por ronda de 6 meses (enero–junio y julio–diciembre)."
      acciones={
        puedePlanificar && (
          <Boton icono={<CalendarPlus className="size-4" />} onClick={() => navegar('/chp/jornadas/nueva')}>
            Planificar jornada
          </Boton>
        )
      }
    />
  );
  const pestanas = (
    <Segmentos
      className="mb-4 w-full max-w-sm"
      etiqueta="Vista"
      valor={vista}
      opciones={VISTAS}
      alCambiar={(v) => setParams(v === 'resumen' ? {} : { vista: v }, { replace: true })}
    />
  );
  if (vista === 'calendario')
    return (
      <>
        {encabezado}
        {pestanas}
        <CalendarioJornadasChp puedePlanificar={puedePlanificar} />
      </>
    );
  if (vista === 'todas')
    return (
      <>
        {encabezado}
        {pestanas}
        <TodasLasJornadasChp />
      </>
    );
  return (
    <>
      {encabezado}
      {pestanas}
      <ResumenJornadasChp />
    </>
  );
}

function ResumenJornadasChp() {
  const navegar = useNavigate();
  const puedePlanificar = useSesion().tiene('chp.jornadas');
  const hoy = hoyYmd();
  const proximas = useJornadasChp({ desde: hoy, estado: 'PLANIFICADA' });
  const pasadas = useJornadasChp({ hasta: hoy });
  const bateyes = useBateyesChp();
  const recientes = (pasadas.data ?? []).filter((j) => j.estado !== 'CANCELADA' && !(j.estado === 'PLANIFICADA' && j.fecha.slice(0, 10) === hoy)).reverse().slice(0, 8);

  return (
    <>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Tarjeta titulo="Próximas">
            {proximas.isPending ? (
              <Cargando />
            ) : proximas.isError ? (
              <ErrorCarga error={proximas.error} />
            ) : !proximas.data.length ? (
              <Vacio icono={<Tent className="size-8" />} titulo="Nada planificado">
                Mira en «Bateyes en esta ronda» cuáles faltan.
              </Vacio>
            ) : (
              <ListaJornadas jornadas={proximas.data} />
            )}
          </Tarjeta>
          <Tarjeta titulo="Recientes">
            {pasadas.isPending ? <Cargando /> : !recientes.length ? <p className="p-5 text-sm text-tenue">Ninguna todavía.</p> : <ListaJornadas jornadas={recientes} />}
          </Tarjeta>
        </div>

        <Tarjeta titulo="Bateyes en esta ronda">
          {bateyes.isPending ? (
            <Cargando />
          ) : bateyes.isError ? (
            <ErrorCarga error={bateyes.error} />
          ) : (
            <ul className="divide-y divide-borde">
              {bateyes.data.map((b) => (
                <li key={b.communityId} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-medium">
                      {b.batey}
                      {b.enEstaRonda ? <Insignia color="#15803d">En esta ronda</Insignia> : b.ninos > 0 && <Insignia color="#a16207">Falta en esta ronda</Insignia>}
                    </p>
                    <p className="text-xs text-tenue">
                      {b.ninos.toLocaleString('es-DO')} niños · última jornada {b.ultima ? diaJornada(b.ultima.fecha) : 'nunca'}
                    </p>
                  </div>
                  {b.proxima ? (
                    <Link to={`/chp/jornadas/${b.proxima.id}`} className="text-sm text-tenue hover:text-tinta">
                      Planificada: <span className="font-medium text-tinta">{diaJornada(b.proxima.fecha)}</span>
                    </Link>
                  ) : (
                    puedePlanificar &&
                    !b.enEstaRonda && (
                      <Boton variante="secundario" className="h-8 px-3 text-xs" onClick={() => navegar(`/chp/jornadas/nueva?batey=${b.communityId}`)}>
                        Planificar
                      </Boton>
                    )
                  )}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </>
  );
}

/** El mes en cuadrícula: clic en un día libre (de hoy en adelante) para planificar; en una jornada, para abrirla. */
function CalendarioJornadasChp({ puedePlanificar }: { puedePlanificar: boolean }) {
  const navegar = useNavigate();
  const mes = useMesDelCalendario();
  const consulta = useJornadasChp({ desde: mes.desde, hasta: mes.hasta });
  const hoy = hoyYmd();
  const ocupados = new Set((consulta.data ?? []).filter((j) => j.estado !== 'CANCELADA').map((j) => j.fecha.slice(0, 10)));
  return (
    <CalendarioMes
      mes={mes}
      items={(consulta.data ?? []).map((j) => ({
        clave: String(j.id),
        fecha: j.fecha.slice(0, 10),
        texto: j.community.name,
        detalle: `${j.community.name} · ${ESTADOS[j.estado].texto}`,
        color: ESTADOS[j.estado].color,
        tachado: j.estado === 'CANCELADA',
        a: `/chp/jornadas/${j.id}`,
      }))}
      alElegirDia={puedePlanificar ? (d) => navegar(`/chp/jornadas/nueva?fecha=${d}`) : undefined}
      puedeElegir={(d) => d >= hoy && !ocupados.has(d)}
      textoElegir="+ Planificar"
      pie={consulta.data?.length ? <div className="border-t border-borde"><TablaJornadasChp jornadas={consulta.data} /></div> : null}
    />
  );
}

const ESTADOS_FILTRO = [
  { value: 'PLANIFICADA', label: 'Planificadas' },
  { value: 'CERRADA', label: 'Cerradas' },
  { value: 'CANCELADA', label: 'Canceladas' },
] as const;

/** Todas las jornadas, con filtros de fecha, batey y estado. */
function TodasLasJornadasChp() {
  const [params, setParams] = useSearchParams();
  const comunidades = useComunidades();
  const desde = params.get('desde') ?? undefined;
  const hasta = params.get('hasta') ?? undefined;
  const batey = params.get('batey') ? Number(params.get('batey')) : undefined;
  const estado = ESTADOS_FILTRO.find((e) => e.value === params.get('estado'))?.value;
  const consulta = useJornadasChp({ desde, hasta, communityId: batey, estado });
  const poner = (cambios: Record<string, string | undefined>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(cambios)) v ? p.set(k, v) : p.delete(k);
        return p;
      },
      { replace: true },
    );
  // La más reciente primero.
  const jornadas = [...(consulta.data ?? [])].reverse();
  const filtrando = !!(desde || hasta || batey || estado);
  return (
    <Tarjeta>
      <div className="space-y-3 border-b border-borde p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Selector
            className="w-auto min-w-44"
            vacio="Todos los bateyes"
            value={batey ?? ''}
            onChange={(e) => poner({ batey: e.target.value })}
            opciones={(comunidades.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            aria-label="Batey"
          />
          <Selector className="w-auto min-w-40" vacio="Todos los estados" value={estado ?? ''} onChange={(e) => poner({ estado: e.target.value })} opciones={[...ESTADOS_FILTRO]} aria-label="Estado" />
          <Periodo key={`${desde}-${hasta}`} desde={desde} hasta={hasta} onCambiar={(r) => poner({ desde: r.desde, hasta: r.hasta })} />
        </div>
        {filtrando && (
          <button type="button" onClick={() => setParams({ vista: 'todas' }, { replace: true })} className="text-sm font-medium text-marca-700 hover:underline">
            Quitar filtros
          </button>
        )}
        {consulta.data && (
          <p className="text-sm text-tenue">
            {jornadas.length.toLocaleString('es-DO')} {jornadas.length === 1 ? 'jornada' : 'jornadas'}
            {filtrando ? ' con esos filtros' : ''}.
          </p>
        )}
      </div>
      {consulta.isPending ? (
        <Cargando />
      ) : consulta.isError ? (
        <ErrorCarga error={consulta.error} />
      ) : !jornadas.length ? (
        <Vacio icono={<Tent className="size-8" />} titulo={filtrando ? 'Ninguna jornada con esos filtros' : 'Ninguna jornada todavía'} />
      ) : (
        <TablaJornadasChp jornadas={jornadas.slice(0, 500)} />
      )}
      {jornadas.length > 500 && <p className="border-t border-borde px-5 py-3 text-sm text-tenue">Se muestran las 500 más recientes: usa los filtros para ver otras.</p>}
    </Tarjeta>
  );
}

/**
 * Jornadas en tabla, con lo que se puede hacer sin abrirlas: a una planificada cambiarle la fecha (en la
 * misma celda), editarla o cancelarla; a una cerrada o cancelada, reabrirla.
 */
function TablaJornadasChp({ jornadas }: { jornadas: JornadaChp[] }) {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const confirmar = useConfirmar();
  const puede = useSesion().tiene('chp.jornadas');
  const hecho = (texto: string) => () => {
    refrescar(cliente);
    toast.success(texto);
  };
  const fecha = useMutation({
    mutationFn: ({ id, fecha }: { id: number; fecha: string }) => editarJornadaChp(id, { fecha }),
    onSuccess: hecho('Fecha cambiada'),
    onError: (e) => toast.error(e.message),
  });
  const cancelar = useMutation({ mutationFn: cancelarJornadaChp, onSuccess: hecho('Jornada cancelada'), onError: (e) => toast.error(e.message) });
  const reabrir = useMutation({ mutationFn: reabrirJornadaChp, onSuccess: hecho('Jornada reabierta: vuelve a estar planificada'), onError: (e) => toast.error(e.message) });
  return (
    <Tabla columnas={['Fecha', 'Batey', 'Estado', 'Detalle', { texto: '', className: 'w-1' }]}>
      {jornadas.map((j) => (
        <tr key={j.id} onClick={() => navegar(`/chp/jornadas/${j.id}`)} className="cursor-pointer hover:bg-fondo">
          <td className="px-5 py-2.5 whitespace-nowrap" onClick={(e) => puede && j.estado === 'PLANIFICADA' && e.stopPropagation()}>
            {puede && j.estado === 'PLANIFICADA' ? (
              <SelectorFecha corto value={j.fecha.slice(0, 10)} onChange={(v) => v && v !== j.fecha.slice(0, 10) && fecha.mutate({ id: j.id, fecha: v })} aria-label="Cambiar la fecha" className="h-8 w-40" />
            ) : (
              diaJornada(j.fecha)
            )}
          </td>
          <td className="px-5 py-2.5 font-medium whitespace-nowrap">{j.community.name}</td>
          <td className="px-5 py-2.5">
            <Insignia color={ESTADOS[j.estado].color}>{ESTADOS[j.estado].texto}</Insignia>
          </td>
          <td className="px-5 py-2.5 text-xs text-tenue">
            {j.resumen?.totales
              ? `${j.resumen.totales.atendidos} atendidos de ${j.resumen.totales.esperados} esperados`
              : j.responsable
                ? `Responsable: ${nombreCompleto(j.responsable)}`
                : j.cerradaPor
                  ? `Cerrada por ${j.cerradaPor}`
                  : '—'}
          </td>
          <td className="px-3 py-2 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
            {puede && j.estado === 'PLANIFICADA' && (
              <>
                <Boton variante="fantasma" className="h-8 px-2" aria-label="Editar" title="Editar" onClick={() => navegar(`/chp/jornadas/${j.id}/editar`)}>
                  <Pencil className="size-4" />
                </Boton>
                <Boton
                  variante="fantasma"
                  className="h-8 px-2 hover:text-red-600"
                  aria-label="Cancelar"
                  title="Cancelar"
                  onClick={async () =>
                    (await confirmar({ titulo: `¿Cancelar la jornada de ${j.community.name}?`, mensaje: 'Queda en el historial como cancelada; se puede reabrir.', confirmar: 'Cancelar jornada' })) && cancelar.mutate(j.id)
                  }
                >
                  <XCircle className="size-4" />
                </Boton>
              </>
            )}
            {puede && j.estado !== 'PLANIFICADA' && (
              <Boton
                variante="fantasma"
                className="h-8 px-2"
                aria-label="Reabrir"
                title="Reabrir"
                onClick={async () =>
                  (await confirmar({
                    titulo: `¿Reabrir la jornada de ${j.community.name}?`,
                    mensaje: j.estado === 'CERRADA' ? 'Vuelve a estar planificada y se borra el resumen del cierre (los controles y la charla se quedan). Al cerrarla otra vez se recalcula.' : 'Vuelve a estar planificada.',
                    confirmar: 'Reabrir',
                    peligro: false,
                  })) && reabrir.mutate(j.id)
                }
              >
                <RotateCcw className="size-4" />
              </Boton>
            )}
          </td>
        </tr>
      ))}
    </Tabla>
  );
}

function ListaJornadas({ jornadas }: { jornadas: JornadaChp[] }) {
  const hoy = hoyYmd();
  return (
    <ul className="divide-y divide-borde">
      {jornadas.map((j) => (
        <li key={j.id}>
          <Link to={`/chp/jornadas/${j.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-fondo">
            <FechaCaja iso={j.fecha} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{j.community.name}</p>
              <p className="text-xs text-tenue">
                {j.resumen?.totales
                  ? `${j.resumen.totales.atendidos} atendidos de ${j.resumen.totales.esperados} esperados`
                  : j.responsable
                    ? `Responsable: ${nombreCompleto(j.responsable)}`
                    : j.cerradaPor
                      ? `Cerrada por ${j.cerradaPor}`
                      : 'Sin responsable'}
              </p>
            </div>
            {j.fecha.slice(0, 10) === hoy && j.estado === 'PLANIFICADA' ? <Insignia color="#15803d">Hoy</Insignia> : <Insignia color={ESTADOS[j.estado].color}>{ESTADOS[j.estado].texto}</Insignia>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ───────────── /chp/jornadas/nueva y /chp/jornadas/:id/editar ───────────── */

export function JornadaChpEditor() {
  const id = Number(useParams().id ?? 0);
  const consulta = useJornadaChp(id);
  // El responsable por defecto (quien planifica) necesita la lista ya cargada.
  const responsables = useResponsablesChp();
  if ((id && consulta.isPending) || responsables.isPending) return <Cargando forma="pagina" />;
  if (id && !consulta.data) return <Vacio titulo="Jornada no encontrada" />;
  return <FormularioJornada jornada={consulta.data?.jornada} />;
}

type DatosForm = { communityId: string; fecha: string; responsableId: string; notas: string };

function FormularioJornada({ jornada }: { jornada?: JornadaChp }) {
  const [params] = useSearchParams();
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const comunidades = useComunidades();
  const responsables = useResponsablesChp();
  const { usuario } = useSesion();
  const { register, handleSubmit, formState, control } = useForm<DatosForm>({
    defaultValues: jornada
      ? { communityId: String(jornada.communityId), fecha: jornada.fecha.slice(0, 10), responsableId: jornada.responsableId ? String(jornada.responsableId) : '', notas: jornada.notas ?? '' }
      : { communityId: params.get('batey') ?? '', fecha: params.get('fecha') ?? '', responsableId: usuario ? String(usuario.id) : '', notas: '' },
  });
  const guardar = useMutation({
    mutationFn: (d: DatosForm) => {
      const datos = { fecha: d.fecha, responsableId: d.responsableId ? Number(d.responsableId) : null, notas: d.notas.trim() || null };
      return jornada ? editarJornadaChp(jornada.id, datos) : crearJornadaChp({ ...datos, communityId: Number(d.communityId) });
    },
    onSuccess: (j) => {
      refrescar(cliente);
      toast.success(jornada ? 'Jornada actualizada' : `Jornada de CHP planificada en ${j.community.name}`);
      navegar(`/chp/jornadas/${j.id}`, { replace: true });
    },
    onError: (e) => toast.error(e.message),
  });
  const e = formState.errors;

  return (
    <>
      <EncabezadoPagina
        titulo={jornada ? `Editar jornada · ${jornada.community.name}` : 'Planificar jornada de CHP'}
        volver={jornada ? { a: `/chp/jornadas/${jornada.id}`, texto: 'Jornada' } : { a: '/chp/jornadas', texto: 'Jornadas' }}
      />
      <form onSubmit={handleSubmit((d) => guardar.mutate(d))} className="max-w-2xl space-y-4">
        <Tarjeta titulo="Jornada">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Campo etiqueta="Batey" error={e.communityId && 'Elige el batey'} className="sm:col-span-2" ayuda={jornada ? 'El batey no se cambia: cancela y planifica otra.' : undefined}>
              <Selector
                vacio="Elegir batey…"
                disabled={!!jornada}
                {...register('communityId', { required: true })}
                opciones={(comunidades.data ?? []).filter((c) => c.isActive || c.id === jornada?.communityId).map((c) => ({ value: c.id, label: c.name }))}
              />
            </Campo>
            <Campo etiqueta="Fecha" error={e.fecha && 'Elige la fecha'}>
              <Controller
                control={control}
                name="fecha"
                rules={{ required: true }}
                render={({ field }) => <SelectorFecha min={jornada ? undefined : hoyYmd()} value={field.value} onChange={field.onChange} aria-invalid={!!e.fecha} aria-label="Fecha de la jornada" />}
              />
            </Campo>
            <Campo etiqueta="Responsable" ayuda="Quienes trabajan en CHP.">
              <Selector vacio="Sin asignar" {...register('responsableId')} opciones={(responsables.data ?? []).map((u) => ({ value: u.id, label: nombreCompleto(u) }))} />
            </Campo>
            <Campo etiqueta="Notas" className="sm:col-span-2" ayuda="Transporte, báscula e infantómetro, quiénes van…">
              <AreaTexto rows={3} {...register('notas')} />
            </Campo>
          </div>
        </Tarjeta>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={() => navegar(-1)}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={guardar.isPending}>
            {jornada ? 'Guardar' : 'Planificar'}
          </Boton>
        </div>
      </form>
    </>
  );
}

/* ───────────── /chp/jornadas/:id ───────────── */

type Filtro = 'faltan' | 'atendidos' | 'riesgo' | 'todos';

export function JornadaChpDetalle() {
  const id = Number(useParams().id);
  const consulta = useJornadaChp(id);
  if (consulta.isPending) return <Cargando forma="pagina" />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} />;
  return <Detalle d={consulta.data} />;
}

function Detalle({ d }: { d: DetalleJornadaChp }) {
  const j = d.jornada;
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const confirmar = useConfirmar();
  const { tiene } = useSesion();
  const enLinea = useEnLinea();
  const pendientes = usePendientes();
  const [filtro, setFiltro] = useState<Filtro>('faltan');
  const [buscar, setBuscar] = useState('');
  const [descarga, setDescarga] = useState<string | null>(null);
  const [charla, setCharla] = useState<FormCharla>(FORM_CHARLA_VACIO);
  const fechaJ = j.fecha.slice(0, 10);
  const hoy = hoyYmd();
  const abierta = j.estado === 'PLANIFICADA';
  const yaLlego = fechaJ <= hoy;
  const puedeRegistrar = tiene('chp.registrar') && abierta && yaLlego;
  const puedePlanificar = tiene('chp.jornadas') && abierta;
  const aqui = `/chp/jornadas/${j.id}`;

  // Lo registrado en este dispositivo que todavía no llegó al servidor, para que la lista lo refleje.
  const enCola = new Map<number, 'control' | 'no-vino' | 'quitar'>();
  for (const p of pendientes) {
    if (p.error) continue;
    const c = p.cuerpo as (DatosControl & { fecha?: string }) | undefined;
    if (p.tipo === 'chp-control' && c?.ninoId && (c.fecha ?? hoy).slice(0, 10) === fechaJ) enCola.set(c.ninoId, 'control');
    const m = p.ruta.match(/^\/chp\/ninos\/(\d+)\/no-vino/);
    if (m && p.tipo === 'chp-no-vino' && (c?.fecha ?? '').slice(0, 10) === fechaJ) enCola.set(Number(m[1]), 'no-vino');
    if (m && p.tipo === 'chp-quitar-no-vino' && p.ruta.endsWith(fechaJ)) enCola.set(Number(m[1]), 'quitar');
  }
  const estado = (n: NinoDeJornada) => {
    const cola = enCola.get(n.id);
    if (n.atendido || cola === 'control') return 'atendido';
    if (cola === 'quitar') return 'falta';
    if (n.noVino || cola === 'no-vino') return 'no-vino';
    return n.esperado ? 'falta' : 'ya-vino';
  };

  const visibles = d.ninos
    .filter((n) => {
      const e = estado(n);
      if (filtro === 'faltan') return e === 'falta' || e === 'no-vino';
      if (filtro === 'atendidos') return e === 'atendido';
      if (filtro === 'riesgo') return n.enRiesgo || (n.atendido?.gravedad ?? 0) >= 2;
      return true;
    })
    .filter((n) => coincide(buscar, { firstName: n.nombre, lastName: n.apellido, patientCode: n.codigo, address: n.direccion }));

  const cerrar = useMutation({
    mutationFn: (ch: CharlaChp | undefined) => cerrarJornadaChp(j.id, ch),
    onSuccess: () => {
      refrescar(cliente);
      toast.success('Jornada cerrada: el resumen queda guardado');
    },
    onError: (e) => toast.error(e.message),
  });
  const reabrir = useMutation({
    mutationFn: () => reabrirJornadaChp(j.id),
    onSuccess: () => {
      refrescar(cliente);
      toast.success('Jornada reabierta: vuelve a estar planificada');
    },
    onError: (e) => toast.error(e.message),
  });
  const cancelar = useMutation({
    mutationFn: () => cancelarJornadaChp(j.id),
    onSuccess: () => {
      refrescar(cliente);
      toast.success('Jornada cancelada');
    },
    onError: (e) => toast.error(e.message),
  });

  const descargar = async () => {
    setDescarga('…');
    try {
      await cliente.fetchQuery({ queryKey: ['chp-jornada', j.id], queryFn: () => obtenerJornadaChp(j.id), staleTime: 0 });
      const n = await descargarNinosDeBatey(cliente, j.communityId, (h, t) => setDescarga(`${h}/${t}`));
      toast.success(`Listo: la jornada y ${n} niños quedan en este dispositivo para trabajar sin internet.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo descargar');
    } finally {
      setDescarga(null);
    }
  };

  const pedirCierre = async () => {
    const faltan = d.ninos.filter((n) => estado(n) === 'falta').length;
    const ch = charlaDeForm(charla, d.totales.atendidos);
    if (ch === 'falta') {
      toast.error('Escribe cuántos adultos participaron en la charla, o marca que no hubo charla.');
      return;
    }
    const ok = await confirmar({
      titulo: `¿Cerrar la jornada de ${j.community.name}?`,
      mensaje: (
        <>
          <p>La lista y las cifras quedan guardadas tal como están ahora.</p>
          <p className="mt-2">{ch ? `Charla: ${ch.ninos} ${ch.ninos === 1 ? 'niño' : 'niños'} y ${ch.adultos} ${ch.adultos === 1 ? 'adulto' : 'adultos'}.` : 'Sin charla.'}</p>
          {faltan > 0 && <p className="mt-2">{faltan === 1 ? 'Un niño esperado sigue' : `${faltan} niños esperados siguen`} sin control ni «No vino».</p>}
          {enCola.size > 0 && <p className="mt-2 font-medium text-amber-700">Hay registros de este dispositivo que todavía no se han enviado: espera a que se envíen antes de cerrar.</p>}
        </>
      ),
      confirmar: 'Cerrar jornada',
      peligro: false,
    });
    if (ok) cerrar.mutate(ch ?? undefined);
  };

  return (
    <>
      <EncabezadoPagina
        titulo={`${j.community.name} · CHP`}
        descripcion={
          <>
            {diaJornada(j.fecha, true)} · <span style={{ color: ESTADOS[j.estado].color }}>{ESTADOS[j.estado].texto}</span>
            {j.responsable && ` · Responsable: ${nombreCompleto(j.responsable)}`}
            {j.cerradaEn && ` · Cerrada ${fechaYHora(j.cerradaEn)}${j.cerradaPor ? ` por ${j.cerradaPor}` : ''}`}
          </>
        }
        volver={{ a: '/chp/jornadas', texto: 'Jornadas' }}
        acciones={
          <>
            {abierta && (
              <Boton variante="secundario" icono={<CloudDownload className="size-4" />} onClick={descargar} cargando={!!descarga} disabled={!enLinea}>
                {descarga ? `Descargando ${descarga}` : 'Descargar'}
              </Boton>
            )}
            {puedePlanificar && (
              <Boton variante="secundario" icono={<Pencil className="size-4" />} onClick={() => navegar(`/chp/jornadas/${j.id}/editar`)}>
                Editar
              </Boton>
            )}
            {tiene('chp.jornadas') && !abierta && (
              <Boton
                variante="secundario"
                icono={<RotateCcw className="size-4" />}
                cargando={reabrir.isPending}
                onClick={async () =>
                  (await confirmar({
                    titulo: '¿Reabrir la jornada?',
                    mensaje: j.estado === 'CERRADA' ? 'Vuelve a estar planificada y se borra el resumen del cierre (los controles y la charla se quedan). Al cerrarla otra vez se recalcula.' : 'Vuelve a estar planificada.',
                    confirmar: 'Reabrir',
                    peligro: false,
                  })) && reabrir.mutate()
                }
              >
                Reabrir
              </Boton>
            )}
            {puedePlanificar && (
              <Boton
                variante="secundario"
                icono={<XCircle className="size-4" />}
                cargando={cancelar.isPending}
                onClick={async () => (await confirmar({ titulo: '¿Cancelar la jornada?', mensaje: 'Queda en el historial como cancelada.', confirmar: 'Cancelar jornada' })) && cancelar.mutate()}
              >
                Cancelar
              </Boton>
            )}
            {puedeRegistrar && (
              <Boton variante="secundario" icono={<UserPlus className="size-4" />} onClick={() => navegar(`/chp/ninos/nuevo?batey=${j.communityId}&volver=${encodeURIComponent(aqui)}&fecha=${fechaJ}`)}>
                Niño nuevo
              </Boton>
            )}
            {puedeRegistrar && (
              <Boton icono={<Lock className="size-4" />} cargando={cerrar.isPending} disabled={!enLinea} onClick={pedirCierre}>
                Cerrar jornada
              </Boton>
            )}
          </>
        }
      />

      {j.notas && <p className="mb-4 rounded-xl border border-borde bg-superficie px-4 py-3 text-sm whitespace-pre-line">{j.notas}</p>}
      {abierta && !yaLlego && <p className="mb-4 rounded-xl border border-borde bg-black/[0.03] px-4 py-3 text-sm">La jornada todavía no ha llegado: así está la lista hoy. Los controles se registran ese día.</p>}

      <Cifras t={d.totales} />
      {puedeRegistrar && <CamposCharla v={charla} set={setCharla} atendidos={d.totales.atendidos} titulo="Charla de la jornada" ayuda="Se guarda al cerrar la jornada y va al reporte para el donante." />}
      {j.estado === 'CERRADA' && <CharlaGuardada j={j} atendidos={d.totales.atendidos} puedeEditar={tiene('chp.registrar')} />}

      <Tarjeta className="mt-4">
        <div className="flex flex-wrap items-center gap-3 border-b border-borde p-4">
          <Segmentos
            etiqueta="Mostrar"
            className="w-full sm:w-auto sm:min-w-[32rem]"
            valor={filtro}
            alCambiar={setFiltro}
            opciones={[
              { value: 'faltan', label: `Faltan (${d.ninos.filter((n) => ['falta', 'no-vino'].includes(estado(n))).length})` },
              { value: 'atendidos', label: `Atendidos (${d.ninos.filter((n) => estado(n) === 'atendido').length})` },
              { value: 'riesgo', label: 'En riesgo' },
              { value: 'todos', label: `Todos (${d.ninos.length})` },
            ]}
          />
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tenue" />
            <Entrada value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Nombre, código o casa" className="pl-9" />
          </div>
        </div>
        {visibles.length === 0 ? (
          <Vacio titulo={filtro === 'faltan' ? 'No falta nadie' : 'Nadie en esta lista'} />
        ) : (
          <ul className="divide-y divide-borde">
            {visibles.map((n) => (
              <FilaNino key={n.id} n={n} estado={estado(n)} enCola={enCola.get(n.id)} fecha={fechaJ} puedeRegistrar={puedeRegistrar} volver={aqui} />
            ))}
          </ul>
        )}
      </Tarjeta>
      <p className="mt-3 text-xs text-tenue">
        Esperados: los niños de 0 a 5 años del batey que no han tenido control de jornada en esta ronda (desde el {diaJornada(d.ronda.desde)}). «En riesgo»: su control anterior salió moderado o severo.
      </p>
    </>
  );
}

/* ───────────── Charla ───────────── */

type FormCharla = { hubo: boolean; ninos: string; adultos: string; comentario: string };
const FORM_CHARLA_VACIO: FormCharla = { hubo: true, ninos: '', adultos: '', comentario: '' };
const formDeCharla = (c: CharlaChp | null | undefined): FormCharla =>
  c ? { hubo: true, ninos: String(c.ninos), adultos: String(c.adultos), comentario: c.comentario ?? '' } : { ...FORM_CHARLA_VACIO, hubo: false };
/** La charla a guardar: null si no hubo; 'falta' si hubo pero no dice cuántos adultos. Sin niños escritos, los atendidos. */
function charlaDeForm(v: FormCharla, atendidos: number): CharlaChp | null | 'falta' {
  if (!v.hubo) return null;
  const entero = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : null);
  const adultos = entero(v.adultos);
  if (adultos === null) return 'falta';
  return { ninos: entero(v.ninos) ?? atendidos, adultos, comentario: v.comentario.trim() || null };
}

function CamposCharla({ v, set, atendidos, titulo, ayuda, accion }: { v: FormCharla; set: (v: FormCharla) => void; atendidos: number; titulo: string; ayuda?: string; accion?: React.ReactNode }) {
  return (
    <Tarjeta className="mt-4" titulo={titulo} accion={accion}>
      <div className="grid gap-4 p-4 sm:grid-cols-[auto_8rem_8rem_1fr] sm:items-start">
        <Casilla etiqueta="Hubo charla" checked={v.hubo} onChange={(e) => set({ ...v, hubo: e.target.checked })} className="sm:mt-8" />
        {v.hubo && (
          <>
            <Campo etiqueta="Niños" ayuda={`Vacío: los atendidos (${atendidos})`}>
              <Entrada inputMode="numeric" value={v.ninos} placeholder={String(atendidos)} onChange={(e) => set({ ...v, ninos: e.target.value.replace(/\D/g, '') })} />
            </Campo>
            <Campo etiqueta="Adultos">
              <Entrada inputMode="numeric" value={v.adultos} onChange={(e) => set({ ...v, adultos: e.target.value.replace(/\D/g, '') })} />
            </Campo>
            <Campo etiqueta="Comentario" ayuda="Lo que se observó: participación, síntomas, mejoras… Va al reporte.">
              <AreaTexto rows={2} maxLength={1000} value={v.comentario} onChange={(e) => set({ ...v, comentario: e.target.value })} />
            </Campo>
          </>
        )}
      </div>
      {ayuda && <p className="px-4 pb-4 text-xs text-tenue">{ayuda}</p>}
    </Tarjeta>
  );
}

/** La charla de una jornada cerrada: se ve y, con permiso, se corrige. */
function CharlaGuardada({ j, atendidos, puedeEditar }: { j: JornadaChp; atendidos: number; puedeEditar: boolean }) {
  const cliente = useQueryClient();
  const [editando, setEditando] = useState<FormCharla | null>(null);
  const guardar = useMutation({
    mutationFn: (c: CharlaChp | null) => guardarCharlaChp(j.id, c),
    onSuccess: () => {
      refrescar(cliente);
      void cliente.invalidateQueries({ queryKey: ['chp-reporte'] });
      void cliente.invalidateQueries({ queryKey: ['chp-anual'] });
      setEditando(null);
      toast.success('Charla guardada');
    },
    onError: (e) => toast.error(e.message),
  });
  if (editando) {
    const enviar = () => {
      const c = charlaDeForm(editando, atendidos);
      if (c === 'falta') return toast.error('Escribe cuántos adultos participaron, o marca que no hubo charla.');
      guardar.mutate(c);
    };
    return (
      <CamposCharla
        v={editando}
        set={setEditando}
        atendidos={atendidos}
        titulo="Charla de la jornada"
        accion={
          <div className="flex gap-2">
            <Boton variante="secundario" onClick={() => setEditando(null)}>
              Cancelar
            </Boton>
            <Boton cargando={guardar.isPending} onClick={enviar}>
              Guardar
            </Boton>
          </div>
        }
      />
    );
  }
  const c = j.charlaChp;
  return (
    <Tarjeta
      className="mt-4"
      titulo="Charla de la jornada"
      accion={
        puedeEditar && (
          <Boton variante="secundario" icono={<Pencil className="size-4" />} onClick={() => setEditando(formDeCharla(c))}>
            {c ? 'Corregir' : 'Anotar charla'}
          </Boton>
        )
      }
    >
      <div className="flex items-start gap-3 p-4 text-sm">
        <MessagesSquare className="mt-0.5 size-4 shrink-0 text-tenue" />
        {c ? (
          <div>
            <p>
              <span className="font-medium">{c.ninos}</span> {c.ninos === 1 ? 'niño' : 'niños'} y <span className="font-medium">{c.adultos}</span> {c.adultos === 1 ? 'adulto' : 'adultos'}
              {c.registradaPor && <span className="text-tenue"> · anotó {c.registradaPor}</span>}
            </p>
            {c.comentario && <p className="mt-1 whitespace-pre-line text-tenue">{c.comentario}</p>}
          </div>
        ) : (
          <p className="text-tenue">No se anotó charla en esta jornada.</p>
        )}
      </div>
    </Tarjeta>
  );
}

function Cifras({ t }: { t: TotalesJornadaChp }) {
  const det = t.detectados;
  const cajas = [
    { texto: 'Esperados', valor: t.esperados, detalle: `de ${t.inscritos} niños` },
    { texto: 'Atendidos', valor: t.atendidos, detalle: t.nuevos ? `${t.nuevos} nuevos` : undefined },
    { texto: 'Faltan', valor: t.faltan, detalle: t.noVino ? `${t.noVino} con «No vino»` : undefined },
    { texto: 'Casos severos', valor: det.severos, color: det.severos ? '#dc2626' : undefined },
  ];
  const lineas = [
    det.agudaSevera + det.agudaModerada > 0 && `${det.agudaSevera + det.agudaModerada} desnutrición aguda (${det.agudaSevera} severa)`,
    det.tallaBaja + det.tallaBajaSevera > 0 && `${det.tallaBaja + det.tallaBajaSevera} talla baja (${det.tallaBajaSevera} severa)`,
    det.bajoPeso + det.bajoPesoSevero > 0 && `${det.bajoPeso + det.bajoPesoSevero} bajo peso`,
    det.sobrepeso + det.obesidad > 0 && `${det.sobrepeso} sobrepeso y ${det.obesidad} obesidad`,
    t.conDosis > 0 && `${t.conDosis} ${t.conDosis === 1 ? 'recibió' : 'recibieron'} alguna dosis (desparasitante, vitamina A, multivitamina o asistencia especial)`,
  ].filter(Boolean);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cajas.map((c) => (
          <div key={c.texto} className="rounded-xl border border-borde bg-superficie px-4 py-3">
            <p className="text-xs text-tenue">{c.texto}</p>
            <p className="tabular text-2xl font-semibold" style={{ color: c.color }}>
              {c.valor.toLocaleString('es-DO')}
            </p>
            {c.detalle && <p className="text-xs text-tenue">{c.detalle}</p>}
          </div>
        ))}
      </div>
      {lineas.length > 0 && <p className="text-sm text-tenue">Detectado en esta jornada: {lineas.join(' · ')}.</p>}
    </div>
  );
}

function FilaNino({
  n,
  estado,
  enCola,
  fecha,
  puedeRegistrar,
  volver,
}: {
  n: NinoDeJornada;
  estado: 'atendido' | 'no-vino' | 'falta' | 'ya-vino';
  enCola?: 'control' | 'no-vino' | 'quitar';
  fecha: string;
  puedeRegistrar: boolean;
  volver: string;
}) {
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const [marcando, setMarcando] = useState(false);
  const [motivo, setMotivo] = useState<MotivoInasistencia | ''>('');
  const [guardando, setGuardando] = useState(false);

  /** Envía, o si no hay señal lo deja en la cola del dispositivo. */
  const enviarOGuardar = async (tipo: 'chp-no-vino' | 'chp-quitar-no-vino') => {
    setGuardando(true);
    const id = nuevoId();
    const cuerpo = tipo === 'chp-no-vino' ? { fecha, motivo: (motivo || 'NO_ESTABA') as MotivoInasistencia, clienteId: id } : undefined;
    const ruta = tipo === 'chp-no-vino' ? `/chp/ninos/${n.id}/no-vino` : `/chp/ninos/${n.id}/no-vino/${fecha}`;
    const enCola = () =>
      agregarPendiente({
        id,
        tipo,
        ruta,
        metodo: tipo === 'chp-no-vino' ? 'POST' : 'DELETE',
        cuerpo,
        resumen: { enlace: volver, paciente: `${nombreNino(n)} · ${n.codigo}`, detalle: tipo === 'chp-no-vino' ? `No vino: ${MOTIVOS_INASISTENCIA[cuerpo!.motivo]}` : 'Deshacer «No vino»' },
      });
    try {
      if (!navigator.onLine) await enCola();
      else
        try {
          if (cuerpo) await marcarNoVinoChp(n.id, cuerpo);
          else await quitarNoVinoChp(n.id, fecha);
        } catch (e) {
          if (!esFaltaDeConexion(e)) throw e;
          await enCola();
        }
      refrescar(cliente);
      setMarcando(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  const a = n.atendido;
  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-3">
      <div className="min-w-56 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <Link to={`/chp/ninos/${n.id}`} className="hover:underline">
            {nombreNino(n)}
          </Link>
          {n.nuevo && <Insignia color="#2563eb">Nuevo</Insignia>}
          {n.enRiesgo && <Insignia color={GRAVEDAD[n.gravedadAnterior ?? 2].color}>Venía {GRAVEDAD[n.gravedadAnterior ?? 2].texto.toLowerCase()}</Insignia>}
        </p>
        <p className="text-xs text-tenue">
          <span className="font-mono">{n.codigo}</span> · {n.sexo === 'FEMALE' ? 'niña' : 'niño'} de {edadEnPalabras(n.edadDias)}
          {n.tutorNombre && ` · ${n.tutorNombre}`}
          {n.direccion && ` · Casa ${n.direccion}`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {estado === 'atendido' ? (
          a ? (
            <>
              <Insignia color={GRAVEDAD[a.gravedad].color}>
                <CheckCircle2 className="size-3.5" /> {GRAVEDAD[a.gravedad].texto}
              </Insignia>
              {a.gravedad > 0 &&
                diagnosticos(a).map((x) => (
                  <span key={x.texto} className="text-xs" style={{ color: x.color }}>
                    {x.texto}
                  </span>
                ))}
            </>
          ) : (
            <Insignia color="#a16207">Control sin enviar</Insignia>
          )
        ) : estado === 'no-vino' ? (
          <>
            <Insignia>No vino{n.noVino ? `: ${MOTIVOS_INASISTENCIA[n.noVino.motivo].toLowerCase()}` : ''}</Insignia>
            {enCola === 'no-vino' && <span className="text-xs text-amber-700">sin enviar</span>}
            {puedeRegistrar && (
              <Boton variante="fantasma" className="h-8 px-2 text-xs" icono={<Undo2 className="size-3.5" />} cargando={guardando} onClick={() => void enviarOGuardar('chp-quitar-no-vino')}>
                Deshacer
              </Boton>
            )}
          </>
        ) : estado === 'ya-vino' ? (
          <span className="text-xs text-tenue">Ya vino en esta ronda</span>
        ) : (
          <span className="text-xs text-amber-700">Falta</span>
        )}

        {puedeRegistrar && !a && enCola !== 'control' && (
          <>
            {estado === 'falta' &&
              (marcando ? (
                <div className="flex items-center gap-2">
                  <Selector
                    className="h-8 w-44 text-xs"
                    vacio="Motivo…"
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value as MotivoInasistencia)}
                    opciones={(Object.keys(MOTIVOS_INASISTENCIA) as MotivoInasistencia[]).map((m) => ({ value: m, label: MOTIVOS_INASISTENCIA[m] }))}
                    aria-label="Motivo"
                  />
                  <Boton className="h-8 px-3 text-xs" cargando={guardando} onClick={() => void enviarOGuardar('chp-no-vino')}>
                    Guardar
                  </Boton>
                  <Boton variante="fantasma" className="h-8 px-2 text-xs" onClick={() => setMarcando(false)}>
                    ✕
                  </Boton>
                </div>
              ) : (
                <Boton variante="secundario" className="h-8 px-3 text-xs" onClick={() => setMarcando(true)}>
                  No vino
                </Boton>
              ))}
            <Boton className={cn('h-8 px-3 text-xs')} icono={<Ruler className="size-3.5" />} onClick={() => navegar(`/chp/control?nino=${n.id}&fecha=${fecha}&volver=${encodeURIComponent(volver)}`)}>
              Control
            </Boton>
          </>
        )}
      </div>
    </li>
  );
}
