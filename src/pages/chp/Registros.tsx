import { Download, ListChecks, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { listarRegistrosChp, useAtendieronChp, useRegistrosChp, type FiltroRegistrosChp, type RegistroChp, type TipoControl } from '../../api/chp';
import { useComunidades } from '../../api/consultas';
import { edadEnPalabras } from '../../chp/edad';
import { diagnosticos, GRAVEDAD, nombreNino } from '../../chp/presentacion';
import { Periodo } from '../../components/Periodo';
import { Boton, Campo, Cargando, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Paginacion, porPaginaDe, recordarPorPagina, Selector, Tabla, Tarjeta, Vacio } from '../../components/ui';
import { descargarCsv } from '../../lib/copiar';
import { cn, fecha, fechaYHora } from '../../lib/formato';

type Orden = NonNullable<FiltroRegistrosChp['orden']>;

const TIPOS: Record<TipoControl, string> = { JORNADA: 'Jornada', SEGUIMIENTO: 'Seguimiento' };
const PROBLEMAS = { aguda: 'Desnutrición aguda', talla: 'Talla baja', peso: 'Bajo peso', obesidad: 'Obesidad o sobrepeso', edema: 'Con edema' } as const;
const SEXOS = { FEMALE: 'Niñas', MALE: 'Niños' } as const;
const EDADES = { menor1: 'Menos de 1 año', '1a2': 'De 1 a 2 años', '2a5': 'De 2 a 5 años' } as const;
const ORIGENES = { app: 'Anotado en la app', anthro: 'Importado de WHO Anthro' } as const;
const RESULTADOS = Object.fromEntries(Object.entries(GRAVEDAD).map(([k, g]) => [k, g.texto])) as Record<string, string>;
/** Las columnas de texto empiezan de la A a la Z; las demás, de lo más reciente o lo mayor. */
const EMPIEZA_ASC = new Set<Orden>(['nino', 'batey', 'tipo', 'atendio']);

const opciones = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
const num = (v: string | null) => (v ? Number(v) : undefined);
const de = <T extends string>(o: Record<T, string>, v: string | null) => (v && v in o ? (v as T) : undefined);
/** Hoy en RD, YYYY-MM-DD. */
const hoy = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);
const esAnthro = (r: RegistroChp) => !!r.clienteId?.startsWith('anthro:');
const atendioDe = (r: RegistroChp) => r.atendioNombre ?? (esAnthro(r) ? 'WHO Anthro' : '—');
const rango = (desde?: string, hasta?: string) => (desde && hasta ? (desde === hasta ? fecha(`${desde}T12:00:00`) : `${fecha(`${desde}T12:00:00`)} – ${fecha(`${hasta}T12:00:00`)}`) : desde ? `desde ${fecha(`${desde}T12:00:00`)}` : `hasta ${fecha(`${hasta}T12:00:00`)}`);

/**
 * /chp/registros — los controles (de la app o importados de Anthro). Por defecto, el control más reciente
 * primero (la fecha en que se anotó queda en el filtro «Anotado» y al pasar el mouse); cualquier columna con flecha se puede ordenar. Los filtros van en la dirección.
 */
export function Registros() {
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const orden: Orden = (params.get('orden') as Orden | null) ?? 'fecha';
  const filtro: FiltroRegistrosChp = {
    page: Number(params.get('pagina')) || 1,
    limit: porPaginaDe(params, 'chp-registros', 25),
    buscar: params.get('q') ?? undefined,
    communityId: num(params.get('batey')),
    desde: params.get('desde') ?? undefined,
    hasta: params.get('hasta') ?? undefined,
    registroDesde: params.get('regDesde') ?? undefined,
    registroHasta: params.get('regHasta') ?? undefined,
    tipo: de(TIPOS, params.get('tipo')),
    gravedad: num(params.get('resultado')),
    problema: de(PROBLEMAS, params.get('problema')),
    sexo: de(SEXOS, params.get('sexo')),
    edad: de(EDADES, params.get('edad')),
    origen: de(ORIGENES, params.get('origen')),
    atendioId: num(params.get('atendio')),
    primeraVez: params.get('primera') === '1' || undefined,
    orden,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
  };
  const [texto, setTexto] = useState(filtro.buscar ?? '');
  const [exportando, setExportando] = useState(false);
  const cambiar = (cambios: Record<string, string | number | undefined>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(cambios)) v !== undefined && v !== '' ? p.set(k, String(v)) : p.delete(k);
        if (!('pagina' in cambios)) p.delete('pagina');
        return p;
      },
      { replace: true },
    );
  useEffect(() => {
    const t = setTimeout(() => texto !== (filtro.buscar ?? '') && cambiar({ q: texto.trim() }), 300);
    return () => clearTimeout(t);
  }, [texto]); // eslint-disable-line react-hooks/exhaustive-deps

  const consulta = useRegistrosChp(filtro);
  const comunidades = useComunidades();
  const atendieron = useAtendieronChp();
  const esHoy = filtro.desde === hoy() && filtro.hasta === hoy();
  const meta = consulta.data?.meta;

  // Los filtros puestos, como etiquetas que se quitan con un clic.
  const nombreBatey = comunidades.data?.find((c) => c.id === filtro.communityId)?.name;
  const etiquetas: { texto: string; quitar: Record<string, undefined> }[] = [
    filtro.desde || filtro.hasta ? { texto: `Control: ${rango(filtro.desde, filtro.hasta)}`, quitar: { desde: undefined, hasta: undefined } } : null,
    filtro.registroDesde || filtro.registroHasta ? { texto: `Anotado: ${rango(filtro.registroDesde, filtro.registroHasta)}`, quitar: { regDesde: undefined, regHasta: undefined } } : null,
    filtro.communityId ? { texto: nombreBatey ?? 'Batey', quitar: { batey: undefined } } : null,
    filtro.tipo ? { texto: TIPOS[filtro.tipo], quitar: { tipo: undefined } } : null,
    filtro.gravedad !== undefined ? { texto: `Resultado: ${RESULTADOS[filtro.gravedad]}`, quitar: { resultado: undefined } } : null,
    filtro.problema ? { texto: PROBLEMAS[filtro.problema], quitar: { problema: undefined } } : null,
    filtro.sexo ? { texto: SEXOS[filtro.sexo], quitar: { sexo: undefined } } : null,
    filtro.edad ? { texto: EDADES[filtro.edad], quitar: { edad: undefined } } : null,
    filtro.origen ? { texto: ORIGENES[filtro.origen], quitar: { origen: undefined } } : null,
    filtro.atendioId ? { texto: `Atendió: ${atendieron.data?.find((a) => a.id === filtro.atendioId)?.nombre ?? '…'}`, quitar: { atendio: undefined } } : null,
    filtro.primeraVez ? { texto: 'Solo primera vez', quitar: { primera: undefined } } : null,
  ].filter((e): e is NonNullable<typeof e> => !!e);
  const [panel, setPanel] = useState(etiquetas.length > 0);
  const hayFiltros = etiquetas.length > 0 || !!filtro.buscar;

  const ordenarPor = (clave: string) => {
    const c = clave as Orden;
    if (c === orden) cambiar({ dir: filtro.dir === 'desc' ? 'asc' : undefined });
    else cambiar({ orden: c === 'fecha' ? undefined : c, dir: EMPIEZA_ASC.has(c) ? 'asc' : undefined });
  };

  // Exporta todas las páginas con los filtros y el orden puestos.
  const exportar = async () => {
    setExportando(true);
    try {
      const filas: RegistroChp[] = [];
      for (let page = 1; ; page++) {
        const r = await listarRegistrosChp({ ...filtro, page, limit: 500 });
        filas.push(...r.data);
        if (page >= r.meta.lastPage) break;
      }
      descargarCsv(
        filas.map((r) => ({
          anotado: esAnthro(r) ? fecha(r.createdAt) : fechaYHora(r.createdAt),
          fecha: fecha(r.fecha),
          codigo: r.nino.codigo,
          nino: nombreNino(r.nino),
          sexo: r.nino.sexo === 'MALE' ? 'Niño' : 'Niña',
          edad: edadEnPalabras(r.edadDias),
          batey: r.nino.community.name,
          tipo: TIPOS[r.tipo],
          primera: r.primeraVez ? 'Sí' : '',
          peso: r.pesoKg,
          talla: r.tallaCm,
          resultado: diagnosticos(r)
            .map((d) => d.texto)
            .join('; '),
          atendio: atendioDe(r),
        })),
        [
          { clave: 'anotado', titulo: 'Anotado' },
          { clave: 'fecha', titulo: 'Fecha del control' },
          { clave: 'codigo', titulo: 'Código' },
          { clave: 'nino', titulo: 'Niño' },
          { clave: 'sexo', titulo: 'Sexo' },
          { clave: 'edad', titulo: 'Edad' },
          { clave: 'batey', titulo: 'Batey' },
          { clave: 'tipo', titulo: 'Tipo' },
          { clave: 'primera', titulo: 'Primera vez' },
          { clave: 'peso', titulo: 'Peso (kg)' },
          { clave: 'talla', titulo: 'Talla (cm)' },
          { clave: 'resultado', titulo: 'Resultado' },
          { clave: 'atendio', titulo: 'Atendió' },
        ],
        'chp-registros',
      );
    } finally {
      setExportando(false);
    }
  };

  return (
    <>
      <EncabezadoPagina
        titulo="Registros"
        descripcion={
          meta
            ? `${meta.total.toLocaleString('es-DO')} ${meta.total === 1 ? 'control' : 'controles'} de ${meta.ninos.toLocaleString('es-DO')} ${meta.ninos === 1 ? 'niño' : 'niños'}${hayFiltros ? ' con esos filtros' : ''}.`
            : 'Los controles registrados, lo último anotado primero.'
        }
        acciones={
          <Boton variante="secundario" icono={<Download className="size-4" />} cargando={exportando} onClick={exportar} disabled={!meta?.total}>
            Exportar CSV
          </Boton>
        }
      />
      <Tarjeta>
        <div className="space-y-3 border-b border-borde p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-60 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tenue" />
              <Entrada type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre, código o tutor" className="pl-9" aria-label="Buscar" />
            </div>
            <Boton variante={esHoy ? 'primario' : 'secundario'} onClick={() => (esHoy ? cambiar({ desde: undefined, hasta: undefined }) : cambiar({ desde: hoy(), hasta: hoy() }))}>
              Hoy
            </Boton>
            <Boton variante="secundario" icono={<SlidersHorizontal className="size-4" />} onClick={() => setPanel(!panel)} aria-expanded={panel}>
              Filtros{etiquetas.length > 0 && <Insignia className="ml-0.5 bg-marca-500 text-tinta">{etiquetas.length}</Insignia>}
            </Boton>
          </div>

          {panel && (
            <div className="space-y-4 rounded-xl bg-fondo p-4">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3">
                <Campo etiqueta="Batey">
                  <Selector vacio="Todos" value={filtro.communityId ?? ''} onChange={(e) => cambiar({ batey: e.target.value })} opciones={(comunidades.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
                </Campo>
                <Campo etiqueta="Tipo">
                  <Selector vacio="Jornada y seguimiento" value={filtro.tipo ?? ''} onChange={(e) => cambiar({ tipo: e.target.value })} opciones={opciones(TIPOS)} />
                </Campo>
                <Campo etiqueta="Resultado">
                  <Selector vacio="Cualquiera" value={filtro.gravedad ?? ''} onChange={(e) => cambiar({ resultado: e.target.value })} opciones={opciones(RESULTADOS)} />
                </Campo>
                <Campo etiqueta="Problema">
                  <Selector vacio="Cualquiera" value={filtro.problema ?? ''} onChange={(e) => cambiar({ problema: e.target.value })} opciones={opciones(PROBLEMAS)} />
                </Campo>
                <Campo etiqueta="Sexo">
                  <Selector vacio="Niños y niñas" value={filtro.sexo ?? ''} onChange={(e) => cambiar({ sexo: e.target.value })} opciones={opciones(SEXOS)} />
                </Campo>
                <Campo etiqueta="Edad en el control">
                  <Selector vacio="Cualquiera" value={filtro.edad ?? ''} onChange={(e) => cambiar({ edad: e.target.value })} opciones={opciones(EDADES)} />
                </Campo>
                <Campo etiqueta="Origen">
                  <Selector vacio="App y Anthro" value={filtro.origen ?? ''} onChange={(e) => cambiar({ origen: e.target.value })} opciones={opciones(ORIGENES)} />
                </Campo>
                <Campo etiqueta="Atendió">
                  <Selector vacio="Cualquiera" value={filtro.atendioId ?? ''} onChange={(e) => cambiar({ atendio: e.target.value })} opciones={(atendieron.data ?? []).map((a) => ({ value: a.id, label: a.nombre }))} />
                </Campo>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!filtro.primeraVez} onChange={(e) => cambiar({ primera: e.target.checked ? '1' : undefined })} />
                Solo primera vez <span className="text-tenue">(el primer control de cada niño: los que entraron al programa)</span>
              </label>
              <div className="grid gap-4 lg:grid-cols-2">
                <Campo etiqueta="Fecha del control">
                  <Periodo key={`c-${filtro.desde}-${filtro.hasta}`} desde={filtro.desde} hasta={filtro.hasta} onCambiar={(r) => cambiar({ desde: r.desde, hasta: r.hasta })} />
                </Campo>
                <Campo etiqueta="Fecha en que se anotó">
                  <Periodo key={`r-${filtro.registroDesde}-${filtro.registroHasta}`} desde={filtro.registroDesde} hasta={filtro.registroHasta} onCambiar={(r) => cambiar({ regDesde: r.desde, regHasta: r.hasta })} />
                </Campo>
              </div>
            </div>
          )}

          {hayFiltros && (
            <div className="flex flex-wrap items-center gap-1.5">
              {etiquetas.map((e) => (
                <button
                  key={e.texto}
                  type="button"
                  onClick={() => cambiar(e.quitar)}
                  className="flex items-center gap-1 rounded-full bg-marca-500/15 px-2.5 py-1 text-xs font-medium text-tinta hover:bg-marca-500/25"
                  title="Quitar este filtro"
                >
                  {e.texto} <X className="size-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setTexto('');
                  setParams((p) => {
                    const n = new URLSearchParams();
                    for (const k of ['orden', 'dir', 'por']) if (p.get(k)) n.set(k, p.get(k)!);
                    return n;
                  }, { replace: true });
                }}
                className="ml-1 text-xs font-medium text-marca-700 hover:underline"
              >
                Quitar todos
              </button>
            </div>
          )}
        </div>

        {consulta.isPending ? (
          <Cargando />
        ) : consulta.isError ? (
          <ErrorCarga error={consulta.error} />
        ) : consulta.data.data.length === 0 ? (
          <Vacio icono={<ListChecks className="size-8" />} titulo={hayFiltros ? 'Ningún registro con esos filtros' : 'Sin registros'}>
            {hayFiltros ? 'Prueba quitando algún filtro.' : 'Los controles se registran en la jornada o en la ficha del niño.'}
          </Vacio>
        ) : (
          <>
            <div className={cn('transition-opacity', consulta.isPlaceholderData && 'opacity-60')}>
              <Tabla
                orden={{ clave: orden, desc: filtro.dir === 'desc' }}
                alOrdenar={ordenarPor}
                columnas={[
                  { texto: 'Fecha', orden: 'fecha' },
                  { texto: 'Niño', orden: 'nino' },
                  { texto: 'Batey', orden: 'batey' },
                  { texto: 'Tipo', orden: 'tipo' },
                  { texto: 'Peso', orden: 'peso' },
                  { texto: 'Talla', orden: 'talla' },
                  { texto: 'Resultado', orden: 'resultado' },
                  { texto: 'Atendió', orden: 'atendio' },
                ]}
              >
                {consulta.data.data.map((r) => (
                  <tr key={r.id} onClick={() => navegar(`/chp/ninos/${r.nino.id}`)} className="cursor-pointer align-top hover:bg-fondo">
                    <td className="px-5 py-3 whitespace-nowrap" title={esAnthro(r) ? undefined : `Anotado el ${fechaYHora(r.createdAt)}`}>
                      {fecha(r.fecha)}
                    </td>
                    <td className="px-5 py-3">
                      <p className="flex items-center gap-1.5 font-medium whitespace-nowrap">
                        {nombreNino(r.nino)}
                        {r.primeraVez && <Insignia color="#1d4ed8">Primera vez</Insignia>}
                      </p>
                      <p className="text-xs whitespace-nowrap text-tenue">
                        <span className="font-mono">{r.nino.codigo}</span> · {r.nino.sexo === 'MALE' ? 'Niño' : 'Niña'} · {edadEnPalabras(r.edadDias)}
                      </p>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      {r.nino.community.name}
                      {r.nino.direccion && <span className="text-tenue"> · Casa {r.nino.direccion}</span>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">{TIPOS[r.tipo]}</td>
                    <td className="tabular px-5 py-3 whitespace-nowrap">{r.pesoKg !== null ? `${r.pesoKg} kg` : '—'}</td>
                    <td className="tabular px-5 py-3 whitespace-nowrap">{r.tallaCm !== null ? `${r.tallaCm} cm` : '—'}</td>
                    <td className="px-5 py-3">
                      {diagnosticos(r).map((x) => (
                        <span key={x.texto} className="block text-sm font-medium" style={{ color: x.color }}>
                          {x.texto}
                        </span>
                      ))}
                      {r.edema && <span className="block text-xs text-red-600">Edema</span>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-tenue">{atendioDe(r)}</td>
                  </tr>
                ))}
              </Tabla>
            </div>
            <Paginacion
              pagina={filtro.page!}
              ultima={consulta.data.meta.lastPage}
              total={consulta.data.meta.total}
              alCambiar={(p) => cambiar({ pagina: p })}
              porPagina={filtro.limit}
              alCambiarPorPagina={(n) => {
                recordarPorPagina('chp-registros', n);
                cambiar({ por: n });
              }}
            />
          </>
        )}
      </Tarjeta>
    </>
  );
}
