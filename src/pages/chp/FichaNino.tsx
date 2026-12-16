import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, Ruler, Trash2, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import {
  darDeBajaNino,
  eliminarControl,
  eliminarDosis,
  FUENTES,
  MOTIVOS_BAJA,
  PARENTESCOS,
  reactivarNino,
  refrescarChp,
  useNino,
  USOS,
  type ControlChp,
  type DosisChp,
  type FichaNino as Ficha,
  type MotivoBaja,
} from '../../api/chp';
import { useSesion } from '../../auth/sesion';
import { curvaPorEdad, DIAS_POR_MES } from '../../chp/crecimiento/zscore';
import { edadEnPalabras } from '../../chp/edad';
import { colorZ, diagnosticos, GRAVEDAD, nombreNino, textoZ } from '../../chp/presentacion';
import { useConfirmar } from '../../components/confirmar';
import { EJE, TOOLTIP } from '../../components/graficas';
import { Boton, Cargando, EncabezadoPagina, Entrada, ErrorCarga, Insignia, Segmentos, Selector, Tabla, Tarjeta, Vacio } from '../../components/ui';
import { cn, fechaDia } from '../../lib/formato';

type Curva = 'pesoEdad' | 'tallaEdad' | 'imcEdad' | 'cefalicoEdad';
const CURVAS: {
  value: Curva;
  label: string;
  unidad: string;
  valor: (c: ControlChp) => number | null;
}[] = [
  {
    value: 'pesoEdad',
    label: 'Peso',
    unidad: 'kg',
    valor: (c) => (c.edema ? null : c.pesoKg),
  },
  {
    value: 'tallaEdad',
    label: 'Talla',
    unidad: 'cm',
    valor: (c) => c.tallaCorregidaCm,
  },
  {
    value: 'imcEdad',
    label: 'IMC',
    unidad: 'kg/m²',
    valor: (c) => (c.edema ? null : c.imc),
  },
  {
    value: 'cefalicoEdad',
    label: 'Cefálico',
    unidad: 'cm',
    valor: (c) => c.perimetroCefalicoCm,
  },
];

/** /chp/ninos/:id — la ficha del niño. */
export function FichaNino() {
  const id = Number(useParams().id);
  const consulta = useNino(id);
  if (consulta.isPending) return <Cargando forma="pagina" />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} />;
  return <Contenido n={consulta.data} />;
}

function Contenido({ n }: { n: Ficha }) {
  const { tiene } = useSesion();
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const confirmar = useConfirmar();
  const [baja, setBaja] = useState(false);
  const puedeRegistrar = tiene('chp.registrar');
  const administra = tiene('chp.administrar');
  const activo = !n.fechaBaja && !n.egresado;
  const ultimo = n.controles[0];
  const g = ultimo ? GRAVEDAD[ultimo.gravedad] : null;

  const reactivar = useMutation({
    mutationFn: () => reactivarNino(n.id),
    onSuccess: () => {
      refrescarChp(cliente, n.id);
      toast.success('Reactivado');
    },
    onError: (e) => toast.error(e.message),
  });

  const borrarControl = async (c: ControlChp) => {
    const ok = await confirmar({
      titulo: `¿Eliminar el control del ${fechaDia(c.fecha)}?`,
      mensaje: c.dosis?.length ? 'Las dosis que se dieron en ese control vuelven al inventario.' : 'Se borra el control con sus medidas.',
    });
    if (!ok) return;
    try {
      await eliminarControl(c.id);
      refrescarChp(cliente, n.id);
      toast.success('Control eliminado');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo eliminar');
    }
  };
  const borrarDosis = async (d: DosisChp) => {
    const ok = await confirmar({
      titulo: `¿Quitar ${d.medication.name} del ${fechaDia(d.fecha)}?`,
      mensaje: 'La dosis vuelve al inventario.',
      confirmar: 'Quitar',
    });
    if (!ok) return;
    try {
      await eliminarDosis(d.id);
      refrescarChp(cliente, n.id);
      toast.success('Dosis quitada');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo quitar');
    }
  };

  const todasLasDosis = [...n.controles.flatMap((c) => c.dosis ?? []), ...n.dosis].sort((a, b) => b.fecha.localeCompare(a.fecha));

  return (
    <>
      <EncabezadoPagina
        titulo={nombreNino(n)}
        descripcion={
          <>
            <span className="font-mono">{n.codigo}</span> · {n.sexo === 'FEMALE' ? 'Niña' : 'Niño'} · {n.egresado ? 'cumplió 5 años' : edadEnPalabras(n.edadDias)}
            {n.fuenteFecha === 'EDAD_APROXIMADA' && ' (aproximada)'} · {n.community.name}
          </>
        }
        volver={{ a: '/chp', texto: 'Niños' }}
        acciones={
          <>
            {puedeRegistrar && (
              <Boton variante="secundario" icono={<Pencil className="size-4" />} onClick={() => navegar(`/chp/ninos/${n.id}/editar`)}>
                Editar
              </Boton>
            )}
            {puedeRegistrar && activo && ultimo && ultimo.gravedad >= 2 && (
              <Boton variante="secundario" icono={<Ruler className="size-4" />} onClick={() => navegar(`/chp/control?nino=${n.id}&tipo=SEGUIMIENTO`)}>
                Seguimiento
              </Boton>
            )}
            {puedeRegistrar && activo && (
              <Boton icono={<Plus className="size-4" />} onClick={() => navegar(`/chp/control?nino=${n.id}`)}>
                Nuevo control
              </Boton>
            )}
          </>
        }
      />

      {n.fechaBaja && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-borde bg-black/[0.03] px-4 py-3 text-sm">
          <span className="flex-1">
            De baja desde el {fechaDia(n.fechaBaja)}: {n.motivoBaja ? MOTIVOS_BAJA[n.motivoBaja].toLowerCase() : ''}
            {n.detalleBaja && ` · ${n.detalleBaja}`}
          </span>
          {administra && (
            <Boton variante="secundario" icono={<RotateCcw className="size-4" />} cargando={reactivar.isPending} onClick={() => reactivar.mutate()}>
              Reactivar
            </Boton>
          )}
        </div>
      )}
      {n.egresado && !n.fechaBaja && <div className="mb-4 rounded-xl border border-borde bg-black/[0.03] px-4 py-3 text-sm">Cumplió 5 años: ya salió del programa. Su historial queda aquí.</div>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Tarjeta titulo="Último control" accion={ultimo && <span className="text-xs text-tenue">{fechaDia(ultimo.fecha)}</span>}>
            {!ultimo ? (
              <Vacio titulo="Sin controles todavía">{puedeRegistrar && activo && 'Registra el primero con "Nuevo control".'}</Vacio>
            ) : (
              <div className="space-y-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  {g && <Insignia color={g.color}>{g.texto}</Insignia>}
                  {diagnosticos(ultimo).map((d) => (
                    <span key={d.texto} className="text-sm font-medium" style={{ color: d.color }}>
                      {d.texto}
                    </span>
                  ))}
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <Dato etiqueta="Peso" valor={ultimo.pesoKg !== null ? `${ultimo.pesoKg} kg` : '—'} />
                  <Dato etiqueta="Talla" valor={ultimo.tallaCm !== null ? `${ultimo.tallaCm} cm` : '—'} />
                  <Dato etiqueta="Peso/talla" valor={textoZ(ultimo.zPesoTalla)} color={colorZ(ultimo.zPesoTalla, true)} />
                  <Dato etiqueta="Talla/edad" valor={textoZ(ultimo.zTallaEdad)} color={colorZ(ultimo.zTallaEdad)} />
                </dl>
              </div>
            )}
          </Tarjeta>

          {n.controles.length > 0 && <Curvas n={n} />}

          <Tarjeta titulo={`Controles (${n.controles.length})`}>
            {n.controles.length === 0 ? (
              <p className="p-5 text-sm text-tenue">Ninguno.</p>
            ) : (
              <Tabla columnas={['Fecha', 'Edad', 'Peso', 'Talla', 'P/T', 'T/E', 'P/E', 'Resultado', 'Atendió', { texto: '', className: 'w-20' }]}>
                {n.controles.map((c) => (
                  <tr key={c.id} className="align-top">
                    <td className="px-5 py-3 whitespace-nowrap">
                      {fechaDia(c.fecha)}
                      {c.tipo === 'SEGUIMIENTO' && <span className="block text-xs text-tenue">Seguimiento</span>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      {edadEnPalabras(c.edadDias)}
                      {c.edadAproximada && <span className="block text-xs text-tenue">aprox.</span>}
                    </td>
                    <td className="tabular px-5 py-3 whitespace-nowrap">{c.pesoKg ?? '—'}</td>
                    <td className="tabular px-5 py-3 whitespace-nowrap">
                      {c.tallaCm ?? '—'}
                      {c.posicion && <span className="block text-xs text-tenue">{c.posicion === 'ACOSTADO' ? 'acostado' : 'de pie'}</span>}
                      {c.posicionDudosa && <span className="block text-xs font-medium text-amber-700">posición dudosa*</span>}
                    </td>
                    {[
                      [c.zPesoTalla, true],
                      [c.zTallaEdad, false],
                      [c.zPesoEdad, false],
                    ].map(([z, ex], i) => (
                      <td
                        key={i}
                        className="tabular px-5 py-3 font-mono whitespace-nowrap"
                        style={{
                          color: colorZ(z as number | null, ex as boolean),
                        }}
                      >
                        {textoZ(z as number | null)}
                      </td>
                    ))}
                    <td className="px-5 py-3">
                      <Insignia color={GRAVEDAD[c.gravedad].color}>{GRAVEDAD[c.gravedad].texto}</Insignia>
                      {c.edema && <span className="block text-xs text-red-600">Edema</span>}
                      {c.notas && <p className="mt-1 max-w-64 text-xs text-tenue">{c.notas}</p>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-tenue">{c.atendioNombre ?? '—'}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      {puedeRegistrar && (
                        <Link
                          to={`/chp/control?nino=${n.id}&editar=${c.id}`}
                          className="inline-flex rounded-md p-1.5 text-tenue hover:bg-black/5 hover:text-tinta"
                          title="Corregir"
                          aria-label="Corregir control"
                        >
                          <Pencil className="size-4" />
                        </Link>
                      )}
                      {administra && (
                        <button onClick={() => void borrarControl(c)} className="rounded-md p-1.5 text-tenue hover:bg-black/5 hover:text-red-600" title="Eliminar" aria-label="Eliminar control">
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </Tabla>
            )}
            {n.controles.some((c) => c.posicionDudosa) && (
              <p className="border-t border-borde px-5 py-3 text-xs text-tenue">
                * Viene de WHO Anthro, donde dice «de pie», aunque a los menores de 2 años se les mide acostados. Se dejó como estaba; si en
                realidad fue acostado, la clasificación de la talla puede cambiar.
              </p>
            )}
          </Tarjeta>
        </div>

        <aside className="space-y-4">
          {activo && n.sugerencias.length > 0 && (
            <Tarjeta titulo="Le toca hoy">
              <ul className="divide-y divide-borde text-sm">
                {n.sugerencias.map((s) => (
                  <li key={s.uso} className="px-5 py-2.5">
                    <span className={cn('font-medium', !s.toca && 'text-tenue')}>
                      {USOS[s.uso]}
                      {s.dosisTexto && ` ${s.dosisTexto}`}
                    </span>
                    <span className="block text-xs text-tenue">{s.motivo}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}

          <Tarjeta titulo="Datos">
            <dl className="space-y-2.5 p-5 text-sm">
              <Fila etiqueta="Nacimiento" valor={`${fechaDia(n.fechaNacimiento)} · ${FUENTES[n.fuenteFecha].toLowerCase()}`} />
              {n.edadDichaMeses !== null && n.edadDichaEn && <Fila etiqueta="Edad dicha" valor={`${n.edadDichaMeses} meses, el ${fechaDia(n.edadDichaEn)}`} />}
              <Fila etiqueta="Tutor" valor={[n.tutorNombre, n.tutorParentesco && PARENTESCOS[n.tutorParentesco].toLowerCase()].filter(Boolean).join(', ') || '—'} />
              <Fila etiqueta="Teléfono" valor={n.tutorTelefono ?? '—'} />
              <Fila etiqueta="Casa" valor={n.direccion ?? '—'} />
              {n.notas && <Fila etiqueta="Notas" valor={n.notas} />}
              <Fila etiqueta="Consentimiento" valor={n.consentimientoDatos ? 'Sí' : 'No registrado'} />
            </dl>
          </Tarjeta>

          <Tarjeta titulo={`Dosis dadas (${todasLasDosis.length})`}>
            {todasLasDosis.length === 0 ? (
              <p className="p-5 text-sm text-tenue">Ninguna.</p>
            ) : (
              <ul className="divide-y divide-borde text-sm">
                {todasLasDosis.map((d) => (
                  <li key={d.id} className="flex items-start gap-2 px-5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {d.medication.name} {d.medication.concentration}
                        {d.cantidad > 1 && <span className="font-normal text-tenue"> ×{d.cantidad}</span>}
                      </p>
                      <p className="text-xs text-tenue">
                        {fechaDia(d.fecha)} · {USOS[d.uso]}
                        {d.dosisTexto && ` · ${d.dosisTexto}`}
                      </p>
                    </div>
                    {puedeRegistrar && (
                      <button onClick={() => void borrarDosis(d)} className="rounded-md p-1 text-tenue hover:bg-black/5 hover:text-red-600" title="Quitar" aria-label="Quitar dosis">
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          {administra &&
            !n.fechaBaja &&
            (baja ? (
              <DarDeBaja n={n} alCerrar={() => setBaja(false)} />
            ) : (
              <Boton variante="fantasma" className="w-full" icono={<UserMinus className="size-4" />} onClick={() => setBaja(true)}>
                Dar de baja
              </Boton>
            ))}
        </aside>
      </div>
    </>
  );
}

const Dato = ({ etiqueta, valor, color }: { etiqueta: string; valor: string; color?: string }) => (
  <div>
    <dt className="text-xs text-tenue">{etiqueta}</dt>
    <dd className="tabular font-mono text-base font-medium" style={{ color }}>
      {valor}
    </dd>
  </div>
);
const Fila = ({ etiqueta, valor }: { etiqueta: string; valor: string }) => (
  <div className="grid grid-cols-[7rem_1fr] gap-2">
    <dt className="text-tenue">{etiqueta}</dt>
    <dd>{valor}</dd>
  </div>
);

/** Las curvas de la OMS (−3, −2, mediana, +2, +3) con los controles del niño encima. */
function Curvas({ n }: { n: Ficha }) {
  const [curva, setCurva] = useState<Curva>('pesoEdad');
  const def = CURVAS.find((c) => c.value === curva)!;
  const puntos = n.controles
    .map((c) => ({
      x: Math.round((c.edadDias / DIAS_POR_MES) * 10) / 10,
      y: def.valor(c),
    }))
    .filter((p): p is { x: number; y: number } => p.y !== null)
    .sort((a, b) => a.x - b.x);
  // Hasta un poco después del último control (mínimo 12 meses), para que la curva no se vea aplastada.
  const hasta = Math.min(60, Math.max(12, Math.ceil(((n.egresado ? 1826 : n.edadDias) / DIAS_POR_MES + 3) / 6) * 6));
  const bandas = curvaPorEdad(curva, n.sexo === 'FEMALE' ? 'F' : 'M', 15)
    .map((p) => ({ x: Math.round((p.dias / DIAS_POR_MES) * 10) / 10, ...p }))
    .filter((p) => p.x <= hasta);
  const LINEAS: {
    k: 'menos3' | 'menos2' | 'mediana' | 'mas2' | 'mas3';
    color: string;
    nombre: string;
  }[] = [
    { k: 'mas3', color: '#dc2626', nombre: '+3' },
    { k: 'mas2', color: '#c2410c', nombre: '+2' },
    { k: 'mediana', color: '#15803d', nombre: 'Mediana' },
    { k: 'menos2', color: '#c2410c', nombre: '−2' },
    { k: 'menos3', color: '#dc2626', nombre: '−3' },
  ];
  return (
    <Tarjeta titulo="Curvas de crecimiento (OMS)" copiable accion={<Segmentos etiqueta="Curva" className="w-80" valor={curva} alCambiar={setCurva} opciones={CURVAS} />}>
      {puntos.length === 0 ? (
        <p className="p-5 text-sm text-tenue">Ningún control tiene {def.label.toLowerCase()}.</p>
      ) : (
        <div className="h-80 p-4">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="#eeebe6" />
              <XAxis {...EJE} type="number" dataKey="x" domain={[0, hasta]} ticks={Array.from({ length: hasta / 6 + 1 }, (_, i) => i * 6)} unit=" m" allowDuplicatedCategory={false} />
              <YAxis {...EJE} type="number" domain={['auto', 'auto']} width={40} unit={` ${def.unidad === 'kg/m²' ? '' : def.unidad}`} />
              <Tooltip {...TOOLTIP} formatter={(v, nombre) => [`${v} ${def.unidad}`, nombre]} labelFormatter={(x) => `${x} meses`} />
              {LINEAS.map((l) => (
                <Line
                  key={l.k}
                  data={bandas}
                  dataKey={l.k}
                  name={l.nombre}
                  stroke={l.color}
                  strokeOpacity={l.k === 'mediana' ? 0.8 : 0.45}
                  strokeWidth={l.k === 'mediana' ? 1.5 : 1}
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                />
              ))}
              <Line data={puntos} dataKey="y" name={nombreNino(n)} stroke="#1d1b18" strokeWidth={2} dot={{ r: 4, fill: '#1d1b18' }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </Tarjeta>
  );
}

function DarDeBaja({ n, alCerrar }: { n: Ficha; alCerrar: () => void }) {
  const cliente = useQueryClient();
  const [motivo, setMotivo] = useState<MotivoBaja | ''>('');
  const [detalle, setDetalle] = useState('');
  const guardar = useMutation({
    mutationFn: () =>
      darDeBajaNino(n.id, {
        motivo: motivo as MotivoBaja,
        detalle: detalle.trim() || undefined,
      }),
    onSuccess: () => {
      refrescarChp(cliente, n.id);
      toast.success('Dado de baja');
      alCerrar();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Tarjeta titulo="Dar de baja">
      <div className="space-y-3 p-5">
        <Selector
          vacio="Motivo…"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value as MotivoBaja)}
          opciones={(Object.keys(MOTIVOS_BAJA) as MotivoBaja[]).map((m) => ({
            value: m,
            label: MOTIVOS_BAJA[m],
          }))}
          aria-label="Motivo de la baja"
        />
        <Entrada value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Detalle (opcional)" aria-label="Detalle" />
        <p className="text-xs text-tenue">Sale de las listas del programa. Su historial se conserva y se puede reactivar.</p>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton variante="peligro" disabled={!motivo} cargando={guardar.isPending} onClick={() => guardar.mutate()}>
            Dar de baja
          </Boton>
        </div>
      </div>
    </Tarjeta>
  );
}
