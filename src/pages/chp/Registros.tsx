import { Download, ListChecks, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { listarRegistrosChp, useRegistrosChp, type FiltroRegistrosChp, type TipoControl } from '../../api/chp';
import { useComunidades } from '../../api/consultas';
import { edadEnPalabras } from '../../chp/edad';
import { diagnosticos, GRAVEDAD, nombreNino } from '../../chp/presentacion';
import { Periodo } from '../../components/Periodo';
import { Boton, Campo, Cargando, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Paginacion, porPaginaDe, recordarPorPagina, Selector, Tabla, Tarjeta, Vacio } from '../../components/ui';
import { descargarCsv } from '../../lib/copiar';
import { cn, fecha } from '../../lib/formato';

const TIPOS: Record<TipoControl, string> = { JORNADA: 'Jornada', SEGUIMIENTO: 'Seguimiento' };
const num = (v: string | null) => (v ? Number(v) : undefined);
/** Hoy en RD, YYYY-MM-DD. */
const hoy = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);
const medidas = (r: { pesoKg: number | null; tallaCm: number | null }) =>
  [r.pesoKg !== null && `${r.pesoKg} kg`, r.tallaCm !== null && `${r.tallaCm} cm`].filter(Boolean).join(' · ') || '—';

/**
 * /chp/registros — los controles registrados (de la app o importados de Anthro), del más reciente al más
 * antiguo, con filtros de fecha, batey, tipo, resultado y «primera vez» (niños que entraron al programa).
 */
export function Registros() {
  const navegar = useNavigate();
  // Los filtros van en la dirección: al volver de la ficha del niño siguen puestos.
  const [params, setParams] = useSearchParams();
  const filtro: FiltroRegistrosChp = {
    page: Number(params.get('pagina')) || 1,
    limit: porPaginaDe(params, 'chp-registros', 25),
    buscar: params.get('q') ?? undefined,
    communityId: num(params.get('batey')),
    desde: params.get('desde') ?? undefined,
    hasta: params.get('hasta') ?? undefined,
    tipo: (params.get('tipo') as TipoControl | null) ?? undefined,
    gravedad: num(params.get('resultado')),
    primeraVez: params.get('primera') === '1' || undefined,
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
  const hayFiltros = [...params.keys()].some((k) => k !== 'pagina' && k !== 'por');
  const esHoy = filtro.desde === hoy() && filtro.hasta === hoy();
  const meta = consulta.data?.meta;

  // Exporta todas las páginas con los filtros puestos.
  const exportar = async () => {
    setExportando(true);
    try {
      const filas = [];
      for (let page = 1; ; page++) {
        const r = await listarRegistrosChp({ ...filtro, page, limit: 500 });
        filas.push(...r.data);
        if (page >= r.meta.lastPage) break;
      }
      descargarCsv(
        filas.map((r) => ({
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
          atendio: r.atendioNombre,
        })),
        [
          { clave: 'fecha', titulo: 'Fecha' },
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
            : 'Los controles registrados, del más reciente al más antiguo.'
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
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tenue" />
              <Entrada type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre, código o tutor" className="pl-9" aria-label="Buscar" />
            </div>
            <Boton variante={esHoy ? 'primario' : 'secundario'} className="h-10" onClick={() => (esHoy ? cambiar({ desde: undefined, hasta: undefined }) : cambiar({ desde: hoy(), hasta: hoy() }))}>
              Hoy
            </Boton>
            <Selector
              className="w-auto min-w-44"
              vacio="Todos los bateyes"
              value={filtro.communityId ?? ''}
              onChange={(e) => cambiar({ batey: e.target.value })}
              opciones={(comunidades.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
              aria-label="Batey"
            />
            <Selector
              className="w-auto min-w-36"
              vacio="Jornada y seguimiento"
              value={filtro.tipo ?? ''}
              onChange={(e) => cambiar({ tipo: e.target.value })}
              opciones={Object.entries(TIPOS).map(([value, label]) => ({ value, label }))}
              aria-label="Tipo"
            />
            <Selector
              className="w-auto min-w-36"
              vacio="Cualquier resultado"
              value={filtro.gravedad ?? ''}
              onChange={(e) => cambiar({ resultado: e.target.value })}
              opciones={Object.entries(GRAVEDAD).map(([value, g]) => ({ value, label: g.texto }))}
              aria-label="Resultado"
            />
            <label className="flex h-10 items-center gap-2 rounded-lg px-2 text-sm">
              <input type="checkbox" checked={!!filtro.primeraVez} onChange={(e) => cambiar({ primera: e.target.checked ? '1' : undefined })} />
              Solo primera vez
            </label>
          </div>
          <Campo etiqueta="Fecha">
            <Periodo key={`${filtro.desde}-${filtro.hasta}`} desde={filtro.desde} hasta={filtro.hasta} onCambiar={(r) => cambiar({ desde: r.desde, hasta: r.hasta })} />
          </Campo>
          {hayFiltros && (
            <button
              onClick={() => {
                setTexto('');
                setParams({}, { replace: true });
              }}
              className="flex items-center gap-1 text-sm font-medium text-marca-700 hover:underline"
            >
              <X className="size-3.5" /> Quitar filtros
            </button>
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
              <Tabla columnas={['Fecha', 'Niño', 'Batey', 'Tipo', 'Peso y talla', 'Resultado', 'Atendió']}>
                {consulta.data.data.map((r) => {
                  const d = diagnosticos(r);
                  return (
                    <tr key={r.id} onClick={() => navegar(`/chp/ninos/${r.nino.id}`)} className="cursor-pointer align-top hover:bg-fondo">
                      <td className="px-5 py-3 whitespace-nowrap">{fecha(r.fecha)}</td>
                      <td className="px-5 py-3">
                        <p className="flex items-center gap-1.5 font-medium whitespace-nowrap">
                          {nombreNino(r.nino)}
                          {r.primeraVez && <Insignia color="#1d4ed8">Primera vez</Insignia>}
                        </p>
                        <p className="text-xs whitespace-nowrap text-tenue">
                          <span className="font-mono">{r.nino.codigo}</span> · {r.nino.sexo === 'MALE' ? 'Niño' : 'Niña'} · {edadEnPalabras(r.edadDias)}
                        </p>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">{r.nino.community.name}</td>
                      <td className="px-5 py-3 whitespace-nowrap">{TIPOS[r.tipo]}</td>
                      <td className="tabular px-5 py-3 whitespace-nowrap">
                        {medidas(r)}
                        {r.edema && <span className="block text-xs text-red-600">Edema</span>}
                      </td>
                      <td className="px-5 py-3">
                        {d.map((x) => (
                          <span key={x.texto} className="block text-sm font-medium" style={{ color: x.color }}>
                            {x.texto}
                          </span>
                        ))}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-tenue">{r.atendioNombre ?? (r.clienteId?.startsWith('anthro:') ? 'WHO Anthro' : '—')}</td>
                    </tr>
                  );
                })}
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
