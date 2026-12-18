import { useQueryClient } from '@tanstack/react-query';
import { Baby, CloudDownload, Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { descargarNinosDeBatey, useNinos, type FiltroNinos } from '../../api/chp';
import { useComunidades } from '../../api/consultas';
import { useSesion } from '../../auth/sesion';
import { edadEnPalabras } from '../../chp/edad';
import { diagnosticos, GRAVEDAD, nombreNino } from '../../chp/presentacion';
import { Boton, Cargando, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Paginacion, porPaginaDe, recordarPorPagina, Selector, Tabla, Tarjeta, Vacio } from '../../components/ui';
import { cn, fechaDia } from '../../lib/formato';
import { usePendientes } from '../../offline/cola';
import { useEnLinea } from '../../offline/datos';

const ESTADOS = [
  { value: 'ACTIVOS', label: 'En el programa (0 a 5 años)' },
  { value: 'EGRESADOS', label: 'Cumplieron 5 años' },
  { value: 'BAJA', label: 'De baja' },
  { value: 'TODOS', label: 'Todos' },
];
const GRAVEDADES = [
  { value: '3', label: 'Último control severo' },
  { value: '2', label: 'Moderado o severo' },
  { value: '1', label: 'Cualquier alerta' },
];

type Orden = NonNullable<FiltroNinos['orden']>;
const EMPIEZA_DESC = new Set<Orden>(['ultimo', 'resultado']);

/** /chp — los niños de CHP, con su último control. */
export function Ninos() {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const puedeRegistrar = useSesion().tiene('chp.registrar');
  const enLinea = useEnLinea();
  const pendientes = usePendientes().filter((p) => p.tipo === 'chp-nino');
  const [params, setParams] = useSearchParams();
  const num = (k: string) => (params.get(k) ? Number(params.get(k)) : undefined);
  const filtro: FiltroNinos = {
    page: num('pagina') ?? 1,
    limit: porPaginaDe(params, 'chp-ninos', 25),
    buscar: params.get('q') ?? undefined,
    communityId: num('batey'),
    estado: (params.get('estado') as FiltroNinos['estado']) ?? 'ACTIVOS',
    gravedadMinima: num('gravedad'),
    sinControl: params.get('sinControl') === '1' || undefined,
    orden: (params.get('orden') as Orden | null) ?? undefined,
    dir: params.get('dir') === 'desc' ? 'desc' : undefined,
  };
  const orden: Orden = filtro.orden ?? 'nombre';
  // El primer clic en una columna de texto o en la edad va de la A a la Z (o del más pequeño); en el
  // último control y el resultado, de lo más reciente o lo más grave. El segundo clic invierte.
  const ordenarPor = (clave: string) => {
    const c = clave as Orden;
    if (c === orden) cambiar({ dir: filtro.dir === 'desc' ? undefined : 'desc' });
    else cambiar({ orden: c === 'nombre' ? undefined : c, dir: EMPIEZA_DESC.has(c) ? 'desc' : undefined });
  };
  const [texto, setTexto] = useState(filtro.buscar ?? '');
  const [descarga, setDescarga] = useState<{
    hechos: number;
    total: number;
  } | null>(null);
  const cambiar = (cambios: Record<string, string | number | undefined>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(cambios)) v ? p.set(k, String(v)) : p.delete(k);
        if (!('pagina' in cambios)) p.delete('pagina');
        return p;
      },
      { replace: true },
    );
  useEffect(() => {
    const t = setTimeout(() => texto !== (filtro.buscar ?? '') && cambiar({ q: texto.trim() }), 300);
    return () => clearTimeout(t);
  }, [texto]);

  const comunidades = useComunidades();
  const consulta = useNinos(filtro);
  const hayFiltros = [...params.keys()].some((k) => !['pagina', 'por', 'orden', 'dir'].includes(k));

  const descargar = async () => {
    if (!filtro.communityId) return;
    setDescarga({ hechos: 0, total: 0 });
    try {
      const n = await descargarNinosDeBatey(cliente, filtro.communityId, (hechos, total) => setDescarga({ hechos, total }));
      toast.success(`Listo: ${n} niños guardados en este dispositivo para trabajar sin internet.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo descargar');
    } finally {
      setDescarga(null);
    }
  };

  return (
    <>
      <EncabezadoPagina
        titulo="Niños"
        descripcion={
          consulta.data ? `${consulta.data.meta.total.toLocaleString('es-DO')} niños${hayFiltros ? ' con estos filtros' : ' en el programa'}.` : 'Crecimiento de los niños de 0 a 5 años (CHP).'
        }
        acciones={
          <>
            {filtro.communityId && (
              <Boton variante="secundario" icono={<CloudDownload className="size-4" />} onClick={descargar} cargando={!!descarga} disabled={!enLinea}>
                {descarga ? `Descargando ${descarga.hechos}/${descarga.total}` : 'Descargar batey'}
              </Boton>
            )}
            {puedeRegistrar && (
              <Boton icono={<Plus className="size-4" />} onClick={() => navegar(`/chp/ninos/nuevo${filtro.communityId ? `?batey=${filtro.communityId}` : ''}`)}>
                Nuevo niño
              </Boton>
            )}
          </>
        }
      />

      {pendientes.length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {pendientes.length === 1 ? 'Un niño registrado sin internet espera' : `${pendientes.length} niños registrados sin internet esperan`} a que vuelva la conexión:{' '}
          {pendientes.map((p) => p.resumen.paciente).join(', ')}.{' '}
          <Link to="/sincronizacion" className="font-medium underline">
            Ver pendientes
          </Link>
        </div>
      )}

      <Tarjeta>
        <div className="flex flex-wrap gap-3 border-b border-borde p-4">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tenue" />
            <Entrada value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre, código, tutor o casa" className="pl-9" />
          </div>
          <Selector
            className="w-auto min-w-44"
            vacio="Todos los bateyes"
            value={filtro.communityId ?? ''}
            onChange={(e) => cambiar({ batey: e.target.value })}
            opciones={(comunidades.data ?? []).map((c) => ({
              value: c.id,
              label: c.name,
            }))}
            aria-label="Batey"
          />
          <Selector
            className="w-auto"
            value={filtro.estado}
            onChange={(e) =>
              cambiar({
                estado: e.target.value === 'ACTIVOS' ? undefined : e.target.value,
              })
            }
            opciones={ESTADOS}
            aria-label="Estado"
          />
          <Selector
            className="w-auto"
            vacio="Cualquier resultado"
            value={filtro.gravedadMinima ?? ''}
            onChange={(e) => cambiar({ gravedad: e.target.value })}
            opciones={GRAVEDADES}
            aria-label="Resultado del último control"
          />
          <label className="flex items-center gap-2 text-sm text-tenue">
            <input type="checkbox" className="size-4 rounded accent-tinta" checked={!!filtro.sinControl} onChange={(e) => cambiar({ sinControl: e.target.checked ? '1' : undefined })} />
            Sin ningún control
          </label>
          {hayFiltros && (
            <button
              onClick={() => {
                setTexto('');
                setParams((p) => new URLSearchParams([...p].filter(([k]) => ['orden', 'dir', 'por'].includes(k))), { replace: true });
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
          <Vacio icono={<Baby className="size-8" />} titulo={hayFiltros ? 'Ningún niño coincide' : 'Todavía no hay niños'}>
            {hayFiltros ? 'Prueba quitando algún filtro.' : puedeRegistrar && 'Registra el primero con "Nuevo niño".'}
          </Vacio>
        ) : (
          <>
            <div className={cn('transition-opacity', consulta.isPlaceholderData && 'opacity-60')}>
              <Tabla
                orden={{ clave: orden, desc: filtro.dir === 'desc' }}
                alOrdenar={ordenarPor}
                columnas={[
                  { texto: 'Niño', orden: 'nombre' },
                  { texto: 'Código', orden: 'codigo' },
                  { texto: 'Edad', orden: 'edad' },
                  { texto: 'Batey', orden: 'batey' },
                  { texto: 'Último control', orden: 'ultimo' },
                  { texto: 'Resultado', orden: 'resultado' },
                ]}
              >
                {consulta.data.data.map((n) => {
                  const g = n.ultimo ? GRAVEDAD[n.ultimo.gravedad] : null;
                  return (
                    <tr key={n.id} onClick={() => navegar(`/chp/ninos/${n.id}`)} className="cursor-pointer hover:bg-fondo">
                      <td className="px-5 py-3">
                        <p className="flex items-center gap-2 font-medium whitespace-nowrap">
                          {nombreNino(n)}
                          {n.fechaBaja && <Insignia>De baja</Insignia>}
                        </p>
                        <p className="text-xs whitespace-nowrap text-tenue">
                          {n.sexo === 'FEMALE' ? 'Niña' : 'Niño'}
                          {n.tutorNombre && ` · ${n.tutorNombre}`}
                        </p>
                      </td>
                      <td className="px-5 py-3 font-mono text-[13px]">{n.codigo}</td>
                      <td className="tabular px-5 py-3 whitespace-nowrap">
                        {n.edadDias > 1826 ? '5 años o más' : edadEnPalabras(n.edadDias)}
                        {n.fuenteFecha === 'EDAD_APROXIMADA' && <span className="block text-xs text-tenue">aproximada</span>}
                      </td>
                      <td className="px-5 py-3">
                        <p className="whitespace-nowrap">{n.community?.name}</p>
                        {n.direccion && <p className="max-w-48 truncate text-xs text-tenue" title={n.direccion}>Casa {n.direccion}</p>}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">{n.ultimo ? fechaDia(n.ultimo.fecha) : <span className="text-tenue">Sin controles</span>}</td>
                      <td className="px-5 py-3">
                        {n.ultimo && g && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Insignia color={g.color}>{g.texto}</Insignia>
                            {n.ultimo.gravedad > 0 &&
                              diagnosticos(n.ultimo).map((d) => (
                                <span key={d.texto} className="text-xs" style={{ color: d.color }}>
                                  {d.texto}
                                </span>
                              ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </Tabla>
            </div>
            <Paginacion
              pagina={filtro.page ?? 1}
              ultima={consulta.data.meta.lastPage}
              total={consulta.data.meta.total}
              alCambiar={(p) => cambiar({ pagina: p })}
              porPagina={filtro.limit ?? 25}
              alCambiarPorPagina={(n) => {
                recordarPorPagina('chp-ninos', n);
                cambiar({ por: n });
              }}
            />
          </>
        )}
      </Tarjeta>
    </>
  );
}
