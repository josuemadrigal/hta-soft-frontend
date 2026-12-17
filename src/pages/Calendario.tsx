import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CalendarPlus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { crearActividad, editarActividad, eliminarActividad, TIPOS_ACTIVIDAD, useCalendario, type Actividad, type DatosActividad, type JornadaCalendario, type TipoActividad } from '../api/calendario';
import { useComunidades } from '../api/consultas';
import { useSesion } from '../auth/sesion';
import { CalendarioMes, useMesDelCalendario, type ItemCalendario } from '../components/CalendarioMes';
import { useConfirmar } from '../components/confirmar';
import { SelectorFecha } from '../components/SelectorFecha';
import { AreaTexto, Boton, Campo, Cargando, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Selector, Vacio } from '../components/ui';
import { cn } from '../lib/formato';

const JORNADAS = {
  HTA: { texto: 'Jornadas de hipertensión', corto: 'HTA', color: '#b45309', ruta: '/jornadas' },
  CHP: { texto: 'Jornadas de niños (CHP)', corto: 'CHP', color: '#15803d', ruta: '/chp/jornadas' },
} as const;
type Capa = keyof typeof JORNADAS | TipoActividad;

const ymdLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtDia = new Intl.DateTimeFormat('es-DO', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const dia = (ymd: string) => fmtDia.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));
const horas = (a: Pick<Actividad, 'horaInicio' | 'horaFin'>) => (a.horaInicio ? `${a.horaInicio}${a.horaFin ? `–${a.horaFin}` : ''}` : 'Todo el día');
const dias = (a: Pick<Actividad, 'fecha' | 'hasta'>) => (a.hasta ? `${dia(a.fecha)} – ${dia(a.hasta)}` : dia(a.fecha));

/**
 * /calendario — el calendario de toda la fundación: las jornadas de HTA y CHP (de los programas que ve el
 * usuario) y las demás actividades: grupos de americanos, operativos médicos, reuniones, capacitaciones…
 * Con calendario.gestionar se agregan con un clic en el día y se editan con un clic en la actividad.
 */
export function Calendario() {
  const puede = useSesion().tiene('calendario.gestionar');
  const mes = useMesDelCalendario();
  const consulta = useCalendario(mes.desde, mes.hasta);
  const [ocultas, setOcultas] = useState<Set<Capa>>(() => new Set(JSON.parse(localStorage.getItem('calendario:ocultas') ?? '[]')));
  const [abierta, setAbierta] = useState<Actividad | { nueva: string } | null>(null);
  const alternar = (c: Capa) => {
    const n = new Set(ocultas);
    if (n.has(c)) n.delete(c);
    else n.add(c);
    setOcultas(n);
    localStorage.setItem('calendario:ocultas', JSON.stringify([...n]));
  };

  const datos = consulta.data;
  const jornadas = (datos?.jornadas ?? []).filter((j) => !ocultas.has(j.programa));
  const actividades = (datos?.actividades ?? []).filter((a) => !ocultas.has(a.tipo));
  const items: ItemCalendario[] = [
    ...actividades.map((a) => ({
      clave: `a${a.id}`,
      fecha: a.fecha.slice(0, 10),
      hasta: a.hasta?.slice(0, 10),
      texto: `${a.horaInicio ? `${a.horaInicio} ` : ''}${a.titulo}`,
      detalle: `${TIPOS_ACTIVIDAD[a.tipo].texto} · ${a.titulo}${a.lugar ? ` · ${a.lugar}` : ''}`,
      color: TIPOS_ACTIVIDAD[a.tipo].color,
      alAbrir: () => setAbierta(a),
    })),
    ...jornadas.map((j) => ({
      clave: `j${j.id}`,
      fecha: j.fecha.slice(0, 10),
      texto: `${JORNADAS[j.programa].corto} · ${j.community.name}`,
      detalle: `${JORNADAS[j.programa].texto}: ${j.community.name}${j.estado === 'CANCELADA' ? ' (cancelada)' : j.estado === 'CERRADA' ? ' (cerrada)' : ''}`,
      color: JORNADAS[j.programa].color,
      tachado: j.estado === 'CANCELADA',
      a: `${JORNADAS[j.programa].ruta}/${j.id}`,
    })),
  ];
  // La agenda del mes: todo en orden de fecha.
  const agenda = [
    ...actividades.map((a) => ({ fecha: a.fecha.slice(0, 10), orden: a.horaInicio ?? '', a, j: null as JornadaCalendario | null })),
    ...jornadas.map((j) => ({ fecha: j.fecha.slice(0, 10), orden: '', a: null as Actividad | null, j })),
  ].sort((x, y) => x.fecha.localeCompare(y.fecha) || x.orden.localeCompare(y.orden));

  const capas: { clave: Capa; texto: string; color: string }[] = [
    ...(datos?.programas ?? []).map((p) => ({ clave: p, texto: JORNADAS[p].texto, color: JORNADAS[p].color })),
    ...Object.entries(TIPOS_ACTIVIDAD).map(([k, t]) => ({ clave: k as TipoActividad, texto: t.texto, color: t.color })),
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Calendario"
        descripcion="Las jornadas de los programas y las demás actividades de la fundación."
        acciones={
          puede && (
            <Boton icono={<CalendarPlus className="size-4" />} onClick={() => setAbierta({ nueva: ymdLocal(new Date()) })}>
              Agregar actividad
            </Boton>
          )
        }
      />
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Qué mostrar">
        {capas.map((c) => {
          const visible = !ocultas.has(c.clave);
          return (
            <button
              key={c.clave}
              type="button"
              aria-pressed={visible}
              onClick={() => alternar(c.clave)}
              className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition', visible ? 'border-transparent' : 'border-borde bg-transparent text-tenue line-through')}
              style={visible ? { backgroundColor: `${c.color}1f`, color: c.color } : undefined}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: visible ? c.color : 'currentColor' }} />
              {c.texto}
            </button>
          );
        })}
      </div>
      {consulta.isError ? (
        <ErrorCarga error={consulta.error} />
      ) : (
        <CalendarioMes
          mes={mes}
          items={items}
          alElegirDia={puede ? (d) => setAbierta({ nueva: d }) : undefined}
          textoElegir="+ Actividad"
          pie={
            consulta.isPending ? (
              <Cargando />
            ) : !agenda.length ? (
              <div className="border-t border-borde">
                <Vacio icono={<CalendarDays className="size-8" />} titulo="Nada este mes">
                  {puede ? 'Haz clic en un día para agregar una actividad.' : undefined}
                </Vacio>
              </div>
            ) : (
              <ul className="divide-y divide-borde border-t border-borde text-sm">
                {agenda.map(({ fecha, a, j }) =>
                  a ? (
                    <li key={`a${a.id}`}>
                      <button type="button" onClick={() => setAbierta(a)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-left hover:bg-fondo">
                        <span className="w-44 shrink-0 text-tenue">{dias(a)}</span>
                        <span className="w-24 shrink-0 text-xs text-tenue">{horas(a)}</span>
                        <span className="min-w-0 flex-1 font-medium">
                          {a.titulo}
                          {(a.lugar || a.community) && <span className="font-normal text-tenue"> · {[a.community?.name, a.lugar].filter(Boolean).join(', ')}</span>}
                        </span>
                        <Insignia color={TIPOS_ACTIVIDAD[a.tipo].color}>{TIPOS_ACTIVIDAD[a.tipo].texto}</Insignia>
                      </button>
                    </li>
                  ) : (
                    <li key={`j${j!.id}`}>
                      <Link to={`${JORNADAS[j!.programa].ruta}/${j!.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 hover:bg-fondo">
                        <span className="w-44 shrink-0 text-tenue">{dia(fecha)}</span>
                        <span className="w-24 shrink-0 text-xs text-tenue">Jornada</span>
                        <span className={cn('min-w-0 flex-1 font-medium', j!.estado === 'CANCELADA' && 'line-through opacity-70')}>{j!.community.name}</span>
                        <Insignia color={JORNADAS[j!.programa].color}>{JORNADAS[j!.programa].corto}</Insignia>
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            )
          }
        />
      )}
      {abierta && (
        <DialogoActividad
          actividad={'id' in abierta ? abierta : null}
          fecha={'nueva' in abierta ? abierta.nueva : undefined}
          puedeEditar={puede}
          alCerrar={() => setAbierta(null)}
        />
      )}
    </>
  );
}

type Form = { titulo: string; tipo: TipoActividad; fecha: string; hasta: string; todoElDia: boolean; horaInicio: string; horaFin: string; lugar: string; communityId: string; responsable: string; notas: string };

/** Ver, agregar o editar una actividad. Sin permiso, solo se ve. */
function DialogoActividad({ actividad, fecha, puedeEditar, alCerrar }: { actividad: Actividad | null; fecha?: string; puedeEditar: boolean; alCerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cliente = useQueryClient();
  const confirmar = useConfirmar();
  const comunidades = useComunidades();
  const [f, setF] = useState<Form>(() => ({
    titulo: actividad?.titulo ?? '',
    tipo: actividad?.tipo ?? 'REUNION',
    fecha: actividad?.fecha.slice(0, 10) ?? fecha ?? '',
    hasta: actividad?.hasta?.slice(0, 10) ?? '',
    todoElDia: !actividad?.horaInicio,
    horaInicio: actividad?.horaInicio ?? '08:00',
    horaFin: actividad?.horaFin ?? '',
    lugar: actividad?.lugar ?? '',
    communityId: actividad?.communityId ? String(actividad.communityId) : '',
    responsable: actividad?.responsable ?? '',
    notas: actividad?.notas ?? '',
  }));
  const poner = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const cerrar = () => {
    ref.current?.close();
    alCerrar();
  };
  const listo = () => {
    void cliente.invalidateQueries({ queryKey: ['calendario'] });
    cerrar();
  };
  const guardar = useMutation({
    mutationFn: () => {
      const d: DatosActividad = {
        titulo: f.titulo.trim(),
        tipo: f.tipo,
        fecha: f.fecha,
        hasta: f.hasta && f.hasta !== f.fecha ? f.hasta : null,
        horaInicio: f.todoElDia ? null : f.horaInicio || null,
        horaFin: f.todoElDia ? null : f.horaFin || null,
        lugar: f.lugar.trim() || null,
        communityId: f.communityId ? Number(f.communityId) : null,
        responsable: f.responsable.trim() || null,
        notas: f.notas.trim() || null,
      };
      return actividad ? editarActividad(actividad.id, d) : crearActividad(d);
    },
    onSuccess: () => {
      toast.success(actividad ? 'Actividad guardada' : 'Actividad agregada');
      listo();
    },
    onError: (e) => toast.error(e.message),
  });
  const borrar = useMutation({
    mutationFn: () => eliminarActividad(actividad!.id),
    onSuccess: () => {
      toast.success('Actividad borrada');
      listo();
    },
    onError: (e) => toast.error(e.message),
  });
  const valido = f.titulo.trim() && f.fecha && (!f.hasta || f.hasta >= f.fecha) && (f.todoElDia || f.horaInicio);
  const soloVer = !puedeEditar;

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
      onClick={(e) => e.target === e.currentTarget && cerrar()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-borde bg-superficie p-0 text-tinta shadow-2xl backdrop:bg-tinta/40 backdrop:backdrop-blur-[2px]"
      aria-labelledby="actividad-titulo"
    >
      <div className="border-b border-borde px-6 py-4">
        <h2 id="actividad-titulo" className="font-semibold">
          {soloVer ? actividad?.titulo : actividad ? 'Editar actividad' : 'Agregar actividad'}
        </h2>
        {actividad?.creadaPor && <p className="text-xs text-tenue">Agregada por {actividad.creadaPor}</p>}
      </div>

      {soloVer && actividad ? (
        <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 px-6 py-5 text-sm">
          <dt className="text-tenue">Tipo</dt>
          <dd>
            <Insignia color={TIPOS_ACTIVIDAD[actividad.tipo].color}>{TIPOS_ACTIVIDAD[actividad.tipo].texto}</Insignia>
          </dd>
          <dt className="text-tenue">Cuándo</dt>
          <dd>
            {dias(actividad)} · {horas(actividad)}
          </dd>
          {(actividad.community || actividad.lugar) && (
            <>
              <dt className="text-tenue">Dónde</dt>
              <dd>{[actividad.community?.name, actividad.lugar].filter(Boolean).join(', ')}</dd>
            </>
          )}
          {actividad.responsable && (
            <>
              <dt className="text-tenue">Responsable</dt>
              <dd>{actividad.responsable}</dd>
            </>
          )}
          {actividad.notas && (
            <>
              <dt className="text-tenue">Notas</dt>
              <dd className="whitespace-pre-line">{actividad.notas}</dd>
            </>
          )}
        </dl>
      ) : (
        <form
          id="form-actividad"
          className="grid gap-4 px-6 py-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (valido) guardar.mutate();
          }}
        >
          <Campo etiqueta="Título" className="sm:col-span-2">
            <Entrada autoFocus value={f.titulo} onChange={(e) => poner('titulo', e.target.value)} maxLength={120} placeholder="Ej.: Grupo de la iglesia de Ohio" required />
          </Campo>
          <Campo etiqueta="Tipo">
            <Selector value={f.tipo} onChange={(e) => poner('tipo', e.target.value as TipoActividad)} opciones={Object.entries(TIPOS_ACTIVIDAD).map(([value, t]) => ({ value, label: t.texto }))} />
          </Campo>
          <Campo etiqueta="Batey (opcional)">
            <Selector vacio="Ninguno" value={f.communityId} onChange={(e) => poner('communityId', e.target.value)} opciones={(comunidades.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
          </Campo>
          <Campo etiqueta="Desde">
            <SelectorFecha corto value={f.fecha} onChange={(v) => setF((x) => ({ ...x, fecha: v, hasta: x.hasta && x.hasta < v ? '' : x.hasta }))} />
          </Campo>
          <Campo etiqueta="Hasta (si dura varios días)">
            <SelectorFecha corto vacio="Un solo día" value={f.hasta} min={f.fecha || undefined} onChange={(v) => poner('hasta', v)} />
          </Campo>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={f.todoElDia} onChange={(e) => poner('todoElDia', e.target.checked)} />
            Todo el día
          </label>
          {!f.todoElDia && (
            <>
              <Campo etiqueta="Hora de inicio">
                <Entrada type="time" value={f.horaInicio} onChange={(e) => poner('horaInicio', e.target.value)} required />
              </Campo>
              <Campo etiqueta="Hora de fin (opcional)">
                <Entrada type="time" value={f.horaFin} onChange={(e) => poner('horaFin', e.target.value)} />
              </Campo>
            </>
          )}
          <Campo etiqueta="Lugar (opcional)">
            <Entrada value={f.lugar} onChange={(e) => poner('lugar', e.target.value)} maxLength={200} placeholder="Ej.: oficina, iglesia, clínica" />
          </Campo>
          <Campo etiqueta="Responsable o contacto (opcional)">
            <Entrada value={f.responsable} onChange={(e) => poner('responsable', e.target.value)} maxLength={200} />
          </Campo>
          <Campo etiqueta="Notas (opcional)" className="sm:col-span-2">
            <AreaTexto rows={3} value={f.notas} onChange={(e) => poner('notas', e.target.value)} maxLength={2000} />
          </Campo>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-borde px-6 py-4">
        {puedeEditar && actividad && (
          <Boton
            variante="fantasma"
            className="mr-auto hover:text-red-600"
            icono={<Trash2 className="size-4" />}
            cargando={borrar.isPending}
            onClick={async () => (await confirmar({ titulo: `¿Borrar «${actividad.titulo}»?`, mensaje: 'Queda anotado en Auditoría.', confirmar: 'Borrar' })) && borrar.mutate()}
          >
            Borrar
          </Boton>
        )}
        <Boton variante="secundario" onClick={cerrar}>
          {soloVer ? 'Cerrar' : 'Cancelar'}
        </Boton>
        {!soloVer && (
          <Boton type="submit" form="form-actividad" cargando={guardar.isPending} disabled={!valido}>
            {actividad ? 'Guardar' : 'Agregar'}
          </Boton>
        )}
      </div>
    </dialog>
  );
}
