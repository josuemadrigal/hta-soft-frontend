import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarRange, FileDown, Save } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  CIFRAS,
  CIFRAS_NINOS,
  CLAVES_CIFRAS,
  descargarWordChp,
  guardarAnioChp,
  useAnioChp,
  useAnualChp,
  useNinosDeCifraChp,
  useReporteChp,
  type CifraNinosChp,
  type CifrasChp,
  type ClaveCifraChp,
  type PeriodoChp,
} from '../../api/chp';
import { useSesion } from '../../auth/sesion';
import { edadEnPalabras } from '../../chp/edad';
import { Boton, Campo, Cargando, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Segmentos, Selector, Tabla, Tarjeta, Vacio } from '../../components/ui';
import { cn, fechaDia } from '../../lib/formato';

/**
 * Reporte de CHP para el donante (Children's Health & Nutrition): la tabla del año y el detalle por
 * batey, como en el reporte que envía la fundación. Toda cifra de niños abre la
 * lista de los niños que cuenta.
 */

const PRIMER_ANIO = 2016;
const diaMes = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** "1 ago – 15 oct" */
export const rangoCorto = (p: PeriodoChp) => `${diaMes.format(new Date(`${p.desde}T00:00:00Z`))} – ${diaMes.format(new Date(`${p.hasta}T00:00:00Z`))}`;
const hoyYmd = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);
const miles = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('es-DO'));
const esDeNinos = (k: ClaveCifraChp): k is CifraNinosChp => (CIFRAS_NINOS as readonly string[]).includes(k);

/** El enlace a la lista de niños de una cifra. */
/** Solo se abren las cifras que salen de la app: antes del inicio son totales sin niños. */
const DE_DOSIS: readonly string[] = ['asistencia', 'multivitamina', 'desparasitante'];
/**
 * Solo se abren las cifras que salen de la app. Antes de inicioApp todo es del formulario «Cantidad
 * Diaria»; las dosis y la asistencia lo son hasta inicioDosisApp (Anthro no guardaba dosis).
 */
const seAbre = (p: PeriodoChp, k: string, cortes: { inicioApp: string; inicioDosisApp: string }) =>
  p.desde >= (DE_DOSIS.includes(k) ? cortes.inicioDosisApp : cortes.inicioApp);
const AVISO_HISTORICO = (c: { inicioApp: string; inicioDosisApp: string }) =>
  `Antes del ${fechaDia(c.inicioApp)} las cifras salen del formulario «CHP Cantidad Diaria», y la vitamina, el desparasitante, la asistencia y las charlas hasta el ${fechaDia(c.inicioDosisApp)} (Anthro no guardaba dosis). Son totales por batey y día (un niño visto dos veces cuenta dos) y no se pueden abrir.`;

/** Cifras que por el momento no se muestran (la fundación las pidió quitar; siguen en el Word). */
const OCULTAS: readonly string[] = ['mejoraronAsistencia', 'noMejoraronAsistencia', 'vitaminaA', 'charlaAdultos'];
const VISIBLES = CLAVES_CIFRAS.filter((k) => !OCULTAS.includes(k));

const enlaceCifra = (p: PeriodoChp, cifra: CifraNinosChp, communityId?: number) =>
  `/chp/reporte/ninos?${new URLSearchParams({ desde: p.desde, hasta: p.hasta, cifra, ...(communityId !== undefined && { communityId: String(communityId) }) })}`;

function Numero({ valor, a, fuerte }: { valor: number | null | undefined; a?: string; fuerte?: boolean }) {
  const t = <span className={cn('tabular', fuerte && 'font-semibold')}>{miles(valor)}</span>;
  // Un cero no abre nada: la lista estaría vacía.
  if (!a || !valor) return t;
  return (
    <Link to={a} title="Ver los niños" className="rounded px-1 underline decoration-borde underline-offset-4 hover:bg-fondo hover:decoration-tinta">
      {t}
    </Link>
  );
}

/* ───────────── /chp/reporte ───────────── */

export function ReporteChp() {
  const [params, setParams] = useSearchParams();
  const { tiene } = useSesion();
  const hoy = hoyYmd();
  const anioActual = Number(hoy.slice(0, 4));
  const anio = Number(params.get('anio')) || anioActual;
  const anual = useAnualChp(anio);
  const periodos = anual.data?.periodos;
  // Por defecto, el trimestre en que cae hoy (o el último que ya empezó).
  const empezados = periodos?.filter((p) => p.desde <= hoy).length ?? 0;
  // «anio»: el año completo; si no, el número del trimestre.
  const t: number | 'anio' = params.get('t') === 'anio' ? 'anio' : Number(params.get('t')) || Math.max(1, empezados);
  const periodoT = t === 'anio' ? (periodos ? { desde: periodos[0].desde, hasta: periodos[3].hasta } : undefined) : periodos?.[t - 1];
  const periodo = periodoT && periodoT.desde <= hoy ? { desde: periodoT.desde, hasta: periodoT.hasta < hoy ? periodoT.hasta : hoy } : null;
  const reporte = useReporteChp(periodo);
  const word = useMutation({
    mutationFn: () => descargarWordChp(anio, t),
    onSuccess: () => toast.success('Reporte descargado: completa los apartados de texto y los gastos antes de enviarlo.'),
    onError: (e) => toast.error(`No se pudo generar el Word: ${e.message}`),
  });

  return (
    <>
      <EncabezadoPagina
        titulo="Reporte para el donante"
        descripcion="CHP · Children's Health & Nutrition. Las cifras salen de los controles, dosis y charlas registrados; toca un número para ver los niños que cuenta."
        acciones={
          <>
            <Selector
              className="w-28"
              value={anio}
              onChange={(e) => setParams({ anio: e.target.value }, { replace: true })}
              opciones={Array.from({ length: anioActual - PRIMER_ANIO + 1 }, (_, i) => ({ value: anioActual - i, label: String(anioActual - i) }))}
            />
            {tiene('chp.metas') && (
              <Link to={`/chp/reporte/anio/${anio}`}>
                <Boton variante="secundario" icono={<CalendarRange className="size-4" />}>
                  Trimestres y metas
                </Boton>
              </Link>
            )}
            <Boton icono={<FileDown className="size-4" />} disabled={!periodo} cargando={word.isPending} onClick={() => word.mutate()}>
              Descargar Word ({t === 'anio' ? `año ${anio}` : `T${t}`})
            </Boton>
          </>
        }
      />

      {anual.isPending ? (
        <Cargando forma="pagina" texto="Calculando las cifras…" />
      ) : anual.isError ? (
        <ErrorCarga error={anual.error} />
      ) : (
        <div className={cn('space-y-4 transition-opacity', anual.isPlaceholderData && 'opacity-60')}>
          {!anual.data.metasGuardadas && (
            <p className="rounded-xl border border-borde bg-black/[0.03] px-4 py-3 text-sm">
              Este año no tiene metas ni fechas de trimestres guardadas: se usan las fechas por defecto (el 3.º trimestre del donante va del 1 de agosto al 15 de octubre).
              {tiene('chp.metas') && (
                <>
                  {' '}
                  <Link to={`/chp/reporte/anio/${anio}`} className="font-medium underline underline-offset-4">
                    Ponerlas
                  </Link>
                </>
              )}
            </p>
          )}
          <TablaAnio a={anual.data} />

          <Segmentos
            etiqueta="Trimestre"
            className="w-full sm:w-auto"
            valor={String(t)}
            alCambiar={(v) => setParams({ anio: String(anio), t: v }, { replace: true })}
            opciones={[
              ...anual.data.periodos.flatMap((p, i) => (p.desde > hoy ? [] : [{ value: String(i + 1), label: `T${i + 1} · ${rangoCorto(p)}` }])),
              ...(anual.data.periodos[0].desde <= hoy ? [{ value: 'anio', label: `Año ${anio} completo` }] : []),
            ]}
          />

          {!periodo ? (
            <Vacio titulo={t === 'anio' ? 'Ese año todavía no ha empezado' : 'Ese trimestre todavía no ha empezado'} />
          ) : reporte.isPending ? (
            <Cargando />
          ) : reporte.isError ? (
            <ErrorCarga error={reporte.error} />
          ) : (
            <div className={cn('space-y-4', reporte.isPlaceholderData && 'opacity-60')}>
              <TablaBateyes r={reporte.data} />
            </div>
          )}
          <Definiciones />
        </div>
      )}
    </>
  );
}

function TablaAnio({ a }: { a: NonNullable<ReturnType<typeof useAnualChp>['data']> }) {
  const columnas: { titulo: ReactNode; periodo: PeriodoChp | null; cifras: CifrasChp | null }[] = [
    { titulo: `${a.anio - 1} total`, periodo: a.anterior?.periodo ?? null, cifras: a.anterior?.cifras ?? null },
    ...a.trimestres.map((q, i) => ({ titulo: `T${i + 1}`, periodo: q.periodo, cifras: q.cifras })),
    { titulo: `${a.anio} hasta hoy`, periodo: a.alAnio?.periodo ?? null, cifras: a.alAnio?.cifras ?? null },
  ];
  return (
    <Tarjeta titulo={`Niños y adultos atendidos · ${a.anio}`}>
      <Tabla
        columnas={[
          'Cifra',
          { texto: columnas[0].titulo as string, className: 'text-right' },
          { texto: `Meta ${a.anio}`, className: 'text-right' },
          ...columnas.slice(1).map((c) => ({ texto: c.titulo as string, className: 'text-right' })),
        ]}
      >
        {VISIBLES.map((k) => (
          <tr key={k}>
            <td className="px-5 py-2.5">
              <p className={cn(k === 'vitaminaA' && 'text-tenue')}>{CIFRAS[k].nombre}</p>
              <p className="text-xs text-tenue">{CIFRAS[k].ingles}</p>
            </td>
            <td className="px-5 py-2.5 text-right">
              <Numero valor={columnas[0].cifras?.[k]} a={columnas[0].periodo && esDeNinos(k) && seAbre(columnas[0].periodo, k, a) ? enlaceCifra(columnas[0].periodo, k) : undefined} />
            </td>
            <td className="px-5 py-2.5 text-right text-tenue">{miles(a.metas[k])}</td>
            {columnas.slice(1).map((c, i) => (
              <td key={i} className="px-5 py-2.5 text-right">
                <Numero valor={c.cifras?.[k]} a={c.periodo && esDeNinos(k) && seAbre(c.periodo, k, a) ? enlaceCifra(c.periodo, k) : undefined} fuerte={i === columnas.length - 2} />
              </td>
            ))}
          </tr>
        ))}
      </Tabla>
      <p className="px-5 pb-4 text-xs text-tenue">
        «Hasta hoy» cuenta cada niño una vez aunque haya venido en varios trimestres.
        {columnas.some((c) => c.periodo && !seAbre(c.periodo, 'multivitamina', a)) && <> {AVISO_HISTORICO(a)}</>}
      </p>
    </Tarjeta>
  );
}

const COLUMNAS_BATEY: CifraNinosChp[] = ['evaluados', 'desnutridos', 'mejoraron', 'asistencia', 'multivitamina', 'desparasitante'];
const TITULOS_BATEY: Record<string, string> = {
  evaluados: 'Evaluados',
  desnutridos: 'Desnutridos',
  mejoraron: 'Mejoraron',
  asistencia: 'Asistencia esp.',
  mejoraronAsistencia: 'Mejoraron c/ asist.',
  noMejoraronAsistencia: 'No mejoraron c/ asist.',
  multivitamina: 'Vitamina',
  desparasitante: 'Desparasitante',
};

function TablaBateyes({ r }: { r: NonNullable<ReturnType<typeof useReporteChp>['data']> }) {
  const [soloVisitados, setSoloVisitados] = useState(true);
  // Por batey de la A a la Z; un clic en otra columna ordena por ella, el segundo invierte el sentido.
  const [orden, setOrden] = useState<{ clave: string; desc: boolean }>({ clave: 'batey', desc: false });
  const ordenarPor = (clave: string) =>
    setOrden((o) => (o.clave === clave ? { clave, desc: !o.desc } : { clave, desc: clave !== 'batey' && clave !== 'fecha' }));
  const valor = (b: (typeof r.bateyes)[number]): string | number | null =>
    orden.clave === 'batey' ? b.batey : orden.clave === 'fecha' ? ([...b.fechas].sort()[0] ?? null) : (b.cifras[orden.clave as CifraNinosChp] ?? null);
  const filas = r.bateyes
    .filter((b) => !soloVisitados || b.cifras.evaluados > 0 || b.fechas.length > 0)
    .sort((x, y) => {
      const a = valor(x);
      const b = valor(y);
      // Los que no tienen dato van al final en cualquier sentido.
      if (a === null || b === null) return a === b ? x.batey.localeCompare(y.batey, 'es') : a === null ? 1 : -1;
      const c = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'es');
      return (orden.desc ? -c : c) || x.batey.localeCompare(y.batey, 'es');
    });
  return (
    <Tarjeta
      titulo={`Por batey · ${rangoCorto(r.periodo)}`}
      accion={
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={!soloVisitados} onChange={(e) => setSoloVisitados(!e.target.checked)} className="size-4 accent-tinta" />
          Ver también los no visitados ({r.bateyes.length - r.bateyes.filter((b) => b.cifras.evaluados > 0 || b.fechas.length > 0).length})
        </label>
      }
    >
      {filas.length === 0 ? (
        <Vacio titulo="Ningún batey visitado en este período" />
      ) : (
        <Tabla
          orden={orden}
          alOrdenar={ordenarPor}
          columnas={[
            { texto: 'Fecha', orden: 'fecha' },
            { texto: 'Batey', orden: 'batey' },
            ...COLUMNAS_BATEY.map((k) => ({ texto: TITULOS_BATEY[k], className: 'text-right', orden: k })),
          ]}
        >
          {filas.map((b) => (
            <tr key={b.communityId ?? `t:${b.batey}`}>
              <td className="px-5 py-2.5 text-tenue">
                <Fechas fechas={b.fechas} />
              </td>
              <td className="px-5 py-2.5 font-medium">{b.batey}</td>
              {COLUMNAS_BATEY.map((k) => (
                <td key={k} className="px-5 py-2.5 text-right">
                  <Numero valor={b.cifras[k]} a={b.cifras[k] && seAbre(r.periodo, k, r) && b.communityId !== null ? enlaceCifra(r.periodo, k, b.communityId) : undefined} />
                </td>
              ))}
            </tr>
          ))}
          <tr className="bg-black/[0.02]">
            <td />
            <td className="px-5 py-2.5 font-semibold">Total</td>
            {COLUMNAS_BATEY.map((k) => (
              <td key={k} className="px-5 py-2.5 text-right">
                <Numero valor={r.totales[k]} a={seAbre(r.periodo, k, r) ? enlaceCifra(r.periodo, k) : undefined} fuerte />
              </td>
            ))}
          </tr>
        </Tabla>
      )}
      {r.historicoDosis && <p className="px-5 py-3 text-xs text-tenue">{AVISO_HISTORICO(r)}</p>}
    </Tarjeta>
  );
}

/** Fechas de visita del batey: hasta dos a la vista; las demás se abren con «+N más». */
function Fechas({ fechas }: { fechas: string[] }) {
  const [todas, setTodas] = useState(false);
  if (fechas.length === 0) return <>—</>;
  const visibles = todas ? fechas : fechas.slice(0, 2);
  return (
    <span className="flex max-w-56 flex-wrap gap-x-2 gap-y-0.5">
      {visibles.map((f) => (
        <span key={f} className="whitespace-nowrap">
          {fechaDia(f)}
        </span>
      ))}
      {fechas.length > 2 && (
        <button type="button" onClick={() => setTodas(!todas)} className="whitespace-nowrap text-tinta underline decoration-borde underline-offset-4 hover:decoration-tinta">
          {todas ? 'menos' : `+${fechas.length - 2} más`}
        </button>
      )}
    </span>
  );
}

function Definiciones() {
  return (
    <div className="rounded-xl border border-borde px-4 py-3 text-xs text-tenue">
      <p className="mb-1 font-medium text-tinta">Cómo se cuenta</p>
      <ul className="list-disc space-y-0.5 pl-4">
        <li>Evaluados: niños con al menos un control (jornada o seguimiento) en el período. El batey es el de su ficha.</li>
        {VISIBLES.filter((k) => CIFRAS[k].ayuda).map((k) => (
          <li key={k}>
            {CIFRAS[k].nombre}: {CIFRAS[k].ayuda!.charAt(0).toLowerCase() + CIFRAS[k].ayuda!.slice(1)}
          </li>
        ))}
        <li>Asistencia especial, multivitamina y desparasitante: niños con una dosis de ese tipo en el período (el tipo lo dice el medicamento en Inventario).</li>
      </ul>
    </div>
  );
}

/* ───────────── /chp/reporte/ninos ───────────── */

const NIVEL: Record<number, { texto: string; color: string }> = {
  0: { texto: 'Sin desnutrición', color: '#15803d' },
  2: { texto: 'Moderada', color: '#c2410c' },
  3: { texto: 'Severa', color: '#dc2626' },
};

export function NinosDeCifraChp() {
  const [params] = useSearchParams();
  const cifra = params.get('cifra') as CifraNinosChp;
  const communityId = params.get('communityId') ? Number(params.get('communityId')) : undefined;
  const p = { desde: params.get('desde') ?? '', hasta: params.get('hasta') ?? '' };
  const valido = !!p.desde && !!p.hasta && (CIFRAS_NINOS as readonly string[]).includes(cifra);
  const consulta = useNinosDeCifraChp(valido ? { ...p, cifra, communityId } : null);
  if (!valido) return <ErrorCarga error={new Error('Enlace incompleto')} />;
  const batey = consulta.data?.[0]?.batey;
  return (
    <>
      <EncabezadoPagina
        titulo={CIFRAS[cifra].nombre}
        descripcion={
          <>
            {fechaDia(p.desde)} – {fechaDia(p.hasta)}
            {communityId !== undefined && batey && ` · ${batey}`}
            {consulta.data && ` · ${consulta.data.length} ${consulta.data.length === 1 ? 'niño' : 'niños'}`}
            {CIFRAS[cifra].ayuda && <span className="mt-1 block text-xs">{CIFRAS[cifra].ayuda}</span>}
          </>
        }
        volver={{ a: '/chp/reporte', texto: 'Reporte' }}
      />
      <Tarjeta>
        {consulta.isPending ? (
          <Cargando />
        ) : consulta.isError ? (
          <ErrorCarga error={consulta.error} />
        ) : consulta.data.length === 0 ? (
          <Vacio titulo="Ningún niño" />
        ) : (
          <Tabla columnas={['Niño', 'Batey', 'Edad', 'Último control', 'Desnutrición', 'Control anterior']}>
            {consulta.data.map((n) => (
              <tr key={n.id}>
                <td className="px-5 py-2.5">
                  <Link to={`/chp/ninos/${n.id}`} className="font-medium underline decoration-borde underline-offset-4 hover:decoration-tinta">
                    {n.nombre} {n.apellido}
                  </Link>
                  <p className="text-xs text-tenue">{n.codigo}</p>
                </td>
                <td className="px-5 py-2.5">{n.batey}</td>
                <td className="px-5 py-2.5 whitespace-nowrap">{n.edadDias === null ? '—' : edadEnPalabras(n.edadDias)}</td>
                <td className="px-5 py-2.5 whitespace-nowrap">
                  {n.ultimoControl ? (
                    <>
                      {fechaDia(new Date(new Date(n.ultimoControl.fecha).getTime() - 4 * 3_600_000).toISOString())}
                      {n.ultimoControl.tipo === 'SEGUIMIENTO' && <span className="text-xs text-tenue"> · seguimiento</span>}
                    </>
                  ) : (
                    <span className="text-tenue">Sin control en el período</span>
                  )}
                </td>
                <td className="px-5 py-2.5">{n.ultimoControl?.nivel != null && <Insignia color={NIVEL[n.ultimoControl.nivel].color}>{NIVEL[n.ultimoControl.nivel].texto}</Insignia>}</td>
                <td className="px-5 py-2.5 whitespace-nowrap">
                  {n.controlAnterior ? (
                    <>
                      <span className="text-tenue">{fechaDia(new Date(new Date(n.controlAnterior.fecha).getTime() - 4 * 3_600_000).toISOString())} · </span>
                      <span style={{ color: NIVEL[n.controlAnterior.nivel].color }}>{NIVEL[n.controlAnterior.nivel].texto}</span>
                    </>
                  ) : (
                    <span className="text-tenue">—</span>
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

/* ───────────── /chp/reporte/anio/:anio ───────────── */

export function AnioChpEditor() {
  const anio = Number(useParams().anio);
  const consulta = useAnioChp(anio);
  if (consulta.isPending) return <Cargando forma="pagina" />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} />;
  return <FormularioAnio key={anio} inicial={consulta.data} />;
}

function FormularioAnio({ inicial }: { inicial: NonNullable<ReturnType<typeof useAnioChp>['data']> }) {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const [periodos, setPeriodos] = useState<PeriodoChp[]>(inicial.periodos);
  const [metas, setMetas] = useState<Partial<Record<ClaveCifraChp, string>>>(() =>
    Object.fromEntries(Object.entries(inicial.metas).map(([k, v]) => [k, v === undefined || v === null ? '' : String(v)])),
  );
  useEffect(() => setPeriodos(inicial.periodos), [inicial.periodos]);
  const guardar = useMutation({
    mutationFn: () =>
      guardarAnioChp(inicial.anio, {
        periodos,
        metas: Object.fromEntries(CLAVES_CIFRAS.filter((k) => k !== 'vitaminaA').map((k) => [k, metas[k] ? Number(metas[k]) : null])),
      }),
    onSuccess: () => {
      for (const k of ['chp-anio', 'chp-anual', 'chp-reporte']) void cliente.invalidateQueries({ queryKey: [k] });
      toast.success('Trimestres y metas guardados');
      navegar(`/chp/reporte?anio=${inicial.anio}`);
    },
    onError: (e) => toast.error(e.message),
  });
  const cambiar = (i: number, campo: 'desde' | 'hasta', v: string) => setPeriodos(periodos.map((p, j) => (j === i ? { ...p, [campo]: v } : p)));

  return (
    <>
      <EncabezadoPagina
        titulo={`Trimestres y metas de CHP · ${inicial.anio}`}
        descripcion={inicial.updatedAt ? `Guardado por ${inicial.updatedBy ?? '—'} el ${fechaDia(inicial.updatedAt)}` : 'Todavía no guardado: se muestran las fechas por defecto.'}
        volver={{ a: `/chp/reporte?anio=${inicial.anio}`, texto: 'Reporte' }}
        acciones={
          <Boton icono={<Save className="size-4" />} cargando={guardar.isPending} onClick={() => guardar.mutate()}>
            Guardar
          </Boton>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Fechas de los trimestres">
          <div className="space-y-3 p-4">
            <p className="text-sm text-tenue">Las pone el donante. Cada trimestre empieza después de que termine el anterior.</p>
            {periodos.map((p, i) => (
              <div key={i} className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)] items-end gap-3">
                <span className="pb-2 font-medium">T{i + 1}</span>
                <Campo etiqueta="Desde">
                  <Entrada type="date" value={p.desde} onChange={(e) => cambiar(i, 'desde', e.target.value)} />
                </Campo>
                <Campo etiqueta="Hasta">
                  <Entrada type="date" value={p.hasta} onChange={(e) => cambiar(i, 'hasta', e.target.value)} />
                </Campo>
              </div>
            ))}
          </div>
        </Tarjeta>
        <Tarjeta titulo={`Metas ${inicial.anio} (Anticipated)`}>
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            {VISIBLES.map((k) => (
              <Campo key={k} etiqueta={CIFRAS[k].nombre}>
                <Entrada inputMode="numeric" value={metas[k] ?? ''} placeholder="—" onChange={(e) => setMetas({ ...metas, [k]: e.target.value.replace(/\D/g, '') })} />
              </Campo>
            ))}
          </div>
        </Tarjeta>
      </div>
    </>
  );
}
