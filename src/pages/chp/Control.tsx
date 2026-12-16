import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Pill } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { crearControl, editarControl, refrescarChp, useMedicamentosChp, useNino, USOS, type ControlChp, type DatosControl, type DatosNino, type TipoControl } from '../../api/chp';
import type { UsoChp } from '../../api/tipos';
import { useSesion } from '../../auth/sesion';
import { BRAQUIAL_MODERADA_CM, BRAQUIAL_SEVERA_CM, clasificar } from '../../chp/crecimiento/clasificar';
import { calcularCrecimiento, DIAS_POR_MES, edadEnDias, EDAD_MAXIMA_DIAS, type Indicador } from '../../chp/crecimiento/zscore';
import { sugerirDosis } from '../../chp/dosis-sugeridas';
import { edadEnPalabras, fechaDesdeEdad } from '../../chp/edad';
import { colorZ, diagnosticos, GRAVEDAD, NOMBRE_INDICADOR, nombreNino, textoZ } from '../../chp/presentacion';
import { SelectorFecha, ymd } from '../../components/SelectorFecha';
import { AreaTexto, Boton, Campo, Cargando, Casilla, comoNumero, EncabezadoPagina, Entrada, Insignia, Segmentos, Tarjeta, Vacio } from '../../components/ui';
import { cn } from '../../lib/formato';
import { agregarPendiente, esFaltaDeConexion, nuevoId, usePendientes } from '../../offline/cola';

/** Lo que el formulario necesita del niño: sirve igual para uno del servidor y para uno registrado sin internet. */
type NinoDelControl = {
  id?: number;
  clienteId?: string;
  nombre: string;
  apellido: string;
  codigo?: string;
  sexo: 'MALE' | 'FEMALE';
  fechaNacimiento: string;
  aproximada: boolean;
  ultimasDosis: Partial<Record<UsoChp, number>>;
  controles: ControlChp[];
};

type Datos = {
  fecha: string;
  tipo: TipoControl;
  pesoKg?: number;
  tallaCm?: number;
  posicion: 'ACOSTADO' | 'DE_PIE' | '';
  edema: boolean;
  perimetroCefalicoCm?: number;
  perimetroBraquialCm?: number;
  notas: string;
  dosis: Record<number, { dar: boolean; cantidad: number; dosisTexto: string }>;
};

/**
 * /chp/control?nino=ID (o ?pendiente=clienteId para un niño registrado sin internet; &editar=ID para
 * corregir un control). Peso, talla y perímetros con el resultado de la OMS al momento, y lo que le toca
 * de desparasitante y vitamina A.
 */
export function Control() {
  const [params] = useSearchParams();
  const ninoId = Number(params.get('nino') ?? 0);
  const pendienteId = params.get('pendiente');
  const editarId = Number(params.get('editar') ?? 0);
  const consulta = useNino(ninoId);
  const pendiente = usePendientes().find((p) => p.tipo === 'chp-nino' && p.id === pendienteId);

  let nino: NinoDelControl | null = null;
  if (ninoId && consulta.data) {
    const n = consulta.data;
    nino = {
      id: n.id,
      nombre: n.nombre,
      apellido: n.apellido,
      codigo: n.codigo,
      sexo: n.sexo,
      fechaNacimiento: n.fechaNacimiento.slice(0, 10),
      aproximada: n.fuenteFecha === 'EDAD_APROXIMADA',
      ultimasDosis: n.ultimasDosis,
      controles: n.controles,
    };
  } else if (pendiente) {
    const d = pendiente.cuerpo as DatosNino;
    let fechaNacimiento = d.fechaNacimiento ?? '';
    if (d.edadAproximada) fechaNacimiento = fechaDesdeEdad(d.edadAproximada, d.edadAproximada.dichaEn ?? ymd(new Date(pendiente.creado))).fechaNacimiento;
    nino = {
      clienteId: pendiente.id,
      nombre: d.nombre,
      apellido: d.apellido,
      sexo: d.sexo,
      fechaNacimiento,
      aproximada: d.fuenteFecha === 'EDAD_APROXIMADA',
      ultimasDosis: {},
      controles: [],
    };
  }

  if (ninoId && consulta.isPending) return <Cargando forma="pagina" />;
  if (!nino) {
    return (
      <Vacio titulo="Niño no encontrado">{pendienteId ? 'Ese registro ya se envió al servidor: búscalo en la lista de niños.' : 'Sin conexión solo se ven los niños del batey que descargaste.'}</Vacio>
    );
  }
  const editando = editarId ? nino.controles.find((c) => c.id === editarId) : undefined;
  if (editarId && !editando) return <Vacio titulo="Control no encontrado" />;
  // Desde una jornada: el control lleva su fecha y al guardar se vuelve a ella.
  const fechaParam = params.get('fecha');
  const volver = params.get('volver');
  return (
    <FormularioControl
      key={`${nino.id ?? nino.clienteId}-${editarId}`}
      nino={nino}
      editando={editando}
      tipoInicial={(params.get('tipo') as TipoControl) ?? 'JORNADA'}
      fechaInicial={fechaParam && /^\d{4}-\d{2}-\d{2}$/.test(fechaParam) ? fechaParam : undefined}
      volver={volver?.startsWith('/chp/') ? volver : undefined}
    />
  );
}

function FormularioControl({
  nino,
  editando,
  tipoInicial,
  fechaInicial,
  volver,
}: {
  nino: NinoDelControl;
  editando?: ControlChp;
  tipoInicial: TipoControl;
  fechaInicial?: string;
  volver?: string;
}) {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const { usuario } = useSesion();
  const medicamentos = useMedicamentosChp();
  const hoy = ymd(new Date());
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const edadHoy = edadEnDias(nino.fechaNacimiento, `${hoy}T16:00:00Z`);

  const { register, handleSubmit, control, watch, setValue, formState } = useForm<Datos>({
    defaultValues: editando
      ? {
          fecha: editando.fecha.slice(0, 10),
          tipo: editando.tipo,
          pesoKg: editando.pesoKg ?? undefined,
          tallaCm: editando.tallaCm ?? undefined,
          posicion: editando.posicion ?? '',
          edema: editando.edema,
          perimetroCefalicoCm: editando.perimetroCefalicoCm ?? undefined,
          perimetroBraquialCm: editando.perimetroBraquialCm ?? undefined,
          notas: editando.notas ?? '',
          dosis: {},
        }
      : {
          fecha: fechaInicial && fechaInicial <= hoy ? fechaInicial : hoy,
          tipo: tipoInicial,
          // Menores de 2 años se miden acostados (longitud); desde los 2, de pie (talla).
          posicion: edadHoy < 731 ? 'ACOSTADO' : 'DE_PIE',
          edema: false,
          notas: '',
          dosis: {},
        },
  });
  const e = formState.errors;
  const v = watch();
  const edadDias = v.fecha ? edadEnDias(nino.fechaNacimiento, `${v.fecha}T16:00:00Z`) : edadHoy;
  const fueraDeEdad = edadDias < 0 || edadDias > EDAD_MAXIMA_DIAS;
  const meses = edadDias / DIAS_POR_MES;

  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const medicion = {
    sexo: nino.sexo === 'FEMALE' ? ('F' as const) : ('M' as const),
    edadDias,
    pesoKg: n(v.pesoKg),
    tallaCm: n(v.tallaCm),
    posicion: v.posicion || null,
    edema: v.edema,
    perimetroCefalicoCm: n(v.perimetroCefalicoCm),
    perimetroBraquialCm: n(v.perimetroBraquialCm),
  };
  const hayMedidas = [medicion.pesoKg, medicion.tallaCm, medicion.perimetroCefalicoCm, medicion.perimetroBraquialCm].some((x) => x !== null) || medicion.edema;
  const resultado = !fueraDeEdad && hayMedidas ? calcularCrecimiento(medicion) : null;
  const clasificacion = resultado ? clasificar(medicion, resultado) : null;

  // Sugerencias para el día del control (la ficha las trae para hoy; el control puede ser de otro día).
  const sugerencias = !editando && !fueraDeEdad ? sugerirDosis(edadDias, nino.ultimasDosis) : [];
  const meds = medicamentos.data ?? [];
  const sugeridoPara = (uso: UsoChp | null) => sugerencias.find((s) => s.uso === uso);
  const dosisDe = (id: number) => {
    const m = meds.find((x) => x.id === id)!;
    const s = sugeridoPara(m.usoChp);
    // Por defecto se marca el primero de cada tipo que le toca.
    const primero = meds.find((x) => x.usoChp === m.usoChp)?.id === m.id;
    return (
      v.dosis[id] ?? {
        dar: !!s?.toca && primero && m.disponible > 0,
        cantidad: 1,
        dosisTexto: s?.dosisTexto ?? '',
      }
    );
  };

  const guardar = handleSubmit(async (d) => {
    setError(null);
    const medidas = {
      pesoKg: d.pesoKg ?? null,
      tallaCm: d.tallaCm ?? null,
      posicion: d.tallaCm ? d.posicion || null : null,
      edema: d.edema,
      perimetroCefalicoCm: d.perimetroCefalicoCm ?? null,
      perimetroBraquialCm: d.perimetroBraquialCm ?? null,
      notas: d.notas.trim() || null,
    };
    setGuardando(true);
    try {
      if (editando) {
        await editarControl(editando.id, {
          ...medidas,
          fecha: d.fecha,
          tipo: d.tipo,
        });
        refrescarChp(cliente, nino.id);
        toast.success('Control corregido');
        navegar(volver ?? `/chp/ninos/${nino.id}`, { replace: true });
        return;
      }
      const dosis = meds
        .map((m) => ({ m, x: dosisDe(m.id) }))
        .filter(({ x }) => x.dar)
        .map(({ m, x }) => ({
          medicationId: m.id,
          cantidad: Math.max(1, Math.round(Number(x.cantidad) || 1)),
          dosisTexto: x.dosisTexto.trim() || undefined,
        }));
      const cuerpo: DatosControl = {
        ...medidas,
        ...(nino.id ? { ninoId: nino.id } : { ninoClienteId: nino.clienteId }),
        fecha: d.fecha,
        tipo: d.tipo,
        dosis,
        clienteId: nuevoId(),
      };
      const guardarSinInternet = async () => {
        await agregarPendiente({
          id: cuerpo.clienteId!,
          tipo: 'chp-control',
          ruta: '/chp/controles',
          metodo: 'POST',
          cuerpo,
          resumen: {
            enlace: nino.id ? `/chp/ninos/${nino.id}` : '/chp',
            paciente: `${nombreNino(nino)}${nino.codigo ? ` · ${nino.codigo}` : ''}`,
            detalle: `Control del ${new Date(`${d.fecha}T12:00:00`).toLocaleDateString('es-DO')}${d.pesoKg ? ` · ${d.pesoKg} kg` : ''}${d.tallaCm ? ` · ${d.tallaCm} cm` : ''}${dosis.length ? ` · ${dosis.length} dosis` : ''}`,
          },
        });
        toast.success('Sin conexión: el control quedó guardado en este dispositivo y se enviará solo al volver la señal.');
        navegar(volver ?? (nino.id ? `/chp/ninos/${nino.id}` : '/chp'), { replace: true });
      };
      if (!navigator.onLine) return await guardarSinInternet();
      try {
        await crearControl(cuerpo);
      } catch (err) {
        if (esFaltaDeConexion(err)) return await guardarSinInternet();
        throw err;
      }
      refrescarChp(cliente, nino.id);
      toast.success(dosis.length ? `Control registrado con ${dosis.length} ${dosis.length === 1 ? 'dosis' : 'dosis'}` : 'Control registrado');
      navegar(volver ?? (nino.id ? `/chp/ninos/${nino.id}` : '/chp'), { replace: true });
    } catch (err) {
      const m = err instanceof Error ? err.message : '';
      const sinStock = m.match(/^Insufficient stock for (.+)\. Required: (\d+), Available: (\d+)/);
      setError(sinStock ? `No hay suficiente ${sinStock[1]}: hacen falta ${sinStock[2]} y quedan ${sinStock[3]}. No se guardó nada.` : m || 'No se pudo guardar el control.');
    } finally {
      setGuardando(false);
    }
  });

  const numero = (nombre: 'pesoKg' | 'tallaCm' | 'perimetroCefalicoCm' | 'perimetroBraquialCm', etiqueta: string, unidad: string, min: number, max: number, ayuda?: string) => (
    <Campo etiqueta={`${etiqueta} (${unidad})`} error={e[nombre] && `Entre ${min} y ${max}`} ayuda={ayuda}>
      <Entrada
        type="number"
        inputMode="decimal"
        step="0.1"
        min={min}
        max={max}
        className="h-11 text-base tabular"
        {...register(nombre, {
          ...comoNumero,
          validate: (x) => x === undefined || (x >= min && x <= max),
        })}
        aria-invalid={!!e[nombre]}
      />
    </Campo>
  );

  const g = clasificacion ? GRAVEDAD[clasificacion.gravedad] : null;
  const filas: { k: Indicador; conExceso?: boolean }[] = [
    { k: 'pesoTalla', conExceso: true },
    { k: 'tallaEdad' },
    { k: 'pesoEdad' },
    { k: 'imcEdad', conExceso: true },
    { k: 'braquialEdad' },
    { k: 'cefalicoEdad' },
  ];

  return (
    <>
      <EncabezadoPagina
        titulo={editando ? 'Corregir control' : v.tipo === 'SEGUIMIENTO' ? 'Visita de seguimiento' : 'Control de crecimiento'}
        descripcion={
          <>
            {nombreNino(nino)}
            {nino.codigo && <span className="font-mono"> · {nino.codigo}</span>} · {nino.sexo === 'FEMALE' ? 'niña' : 'niño'} de {fueraDeEdad ? '—' : edadEnPalabras(edadDias)}
            {nino.aproximada && ' (edad aproximada)'}
          </>
        }
        volver={{
          a: nino.id ? `/chp/ninos/${nino.id}` : '/chp',
          texto: nino.id ? 'Ficha' : 'Niños',
        }}
      />
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]" noValidate>
        <div className="space-y-4">
          <Tarjeta titulo="Control">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Campo etiqueta="Fecha" error={e.fecha && 'Requerida, y no futura'}>
                <Controller
                  control={control}
                  name="fecha"
                  rules={{ validate: (x) => !!x && x <= hoy }}
                  render={({ field }) => <SelectorFecha className="h-11" value={field.value} onChange={field.onChange} min={nino.fechaNacimiento} max={hoy} aria-label="Fecha del control" />}
                />
              </Campo>
              <Campo etiqueta="Tipo" grupo>
                <Segmentos
                  etiqueta="Tipo de control"
                  className="h-11 items-center"
                  valor={v.tipo}
                  alCambiar={(t) => setValue('tipo', t)}
                  opciones={[
                    { value: 'JORNADA', label: 'Jornada' },
                    { value: 'SEGUIMIENTO', label: 'Seguimiento' },
                  ]}
                />
              </Campo>
              {fueraDeEdad && <p className="text-sm text-red-600 sm:col-span-2">{edadDias < 0 ? 'La fecha es anterior al nacimiento.' : 'Ese día ya tenía 5 años: CHP es de 0 a 5 años.'}</p>}
            </div>
          </Tarjeta>

          <Tarjeta titulo="Medidas">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              {numero('pesoKg', 'Peso', 'kg', 0.5, 40)}
              {numero('tallaCm', edadDias < 731 ? 'Longitud' : 'Talla', 'cm', 35, 130)}
              <Campo
                etiqueta="¿Cómo se midió?"
                grupo
                ayuda={edadDias < 731 ? 'Antes de los 2 años, acostado. Si se midió de pie se suman 0,7 cm.' : 'Desde los 2 años, de pie. Si se midió acostado se restan 0,7 cm.'}
              >
                <Segmentos
                  etiqueta="Posición"
                  valor={v.posicion}
                  alCambiar={(p) => setValue('posicion', p)}
                  opciones={[
                    { value: 'ACOSTADO', label: 'Acostado' },
                    { value: 'DE_PIE', label: 'De pie' },
                  ]}
                />
              </Campo>
              <div className="flex items-end pb-2">
                <Casilla etiqueta="Edema en ambos pies" {...register('edema')} />
              </div>
              {numero(
                'perimetroBraquialCm',
                'Perímetro braquial',
                'cm',
                5,
                30,
                meses >= 6 ? `Menos de ${BRAQUIAL_MODERADA_CM} cm es desnutrición aguda; menos de ${BRAQUIAL_SEVERA_CM}, severa.` : 'Se usa desde los 6 meses.',
              )}
              {numero('perimetroCefalicoCm', 'Perímetro cefálico', 'cm', 25, 60)}
              <Campo etiqueta="Notas" className="sm:col-span-2">
                <AreaTexto {...register('notas')} placeholder="Lo que observaste, lo que se le indicó al tutor…" />
              </Campo>
            </div>
          </Tarjeta>

          {!editando && (
            <Tarjeta titulo="Desparasitante, vitamina A y suplementos">
              {sugerencias.length > 0 && (
                <ul className="flex flex-wrap gap-2 border-b border-borde px-5 py-3 text-sm">
                  {sugerencias.map((s) => (
                    <li key={s.uso} className={cn('rounded-lg px-3 py-1.5', s.toca ? 'bg-marca-100 text-tinta' : 'bg-black/5 text-tenue')}>
                      <span className="font-medium">{USOS[s.uso]}</span>
                      {s.dosisTexto && ` ${s.dosisTexto}`}: {s.motivo.toLowerCase()}
                    </li>
                  ))}
                </ul>
              )}
              {medicamentos.isPending ? (
                <Cargando forma="linea" />
              ) : meds.length === 0 ? (
                <p className="p-5 text-sm text-tenue">No hay medicamentos marcados para CHP en el inventario. Márcalos en Inventario → editar medicamento.</p>
              ) : (
                <ul className="divide-y divide-borde">
                  {meds.map((m) => {
                    const x = dosisDe(m.id);
                    const poner = (cambio: Partial<typeof x>) =>
                      setValue('dosis', {
                        ...v.dosis,
                        [m.id]: { ...x, ...cambio },
                      });
                    return (
                      <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                        <label className="flex min-w-56 flex-1 cursor-pointer items-center gap-3">
                          <input type="checkbox" className="size-5 rounded accent-tinta" checked={x.dar} onChange={(ev) => poner({ dar: ev.target.checked })} disabled={m.disponible <= 0 && !x.dar} />
                          <Pill className="size-4 text-tenue" />
                          <span>
                            <span className="font-medium">
                              {m.name} {m.concentration}
                            </span>
                            <span className="block text-xs text-tenue">
                              {m.usoChp ? USOS[m.usoChp] : 'Sin tipo'} · {m.disponible > 0 ? `${m.disponible.toLocaleString('es-DO')} disponibles` : 'agotado'}
                            </span>
                          </span>
                        </label>
                        {x.dar && (
                          <>
                            <Entrada type="number" min={1} max={500} className="w-20" value={x.cantidad} onChange={(ev) => poner({ cantidad: Number(ev.target.value) })} aria-label="Unidades" />
                            <Entrada className="w-40" value={x.dosisTexto} onChange={(ev) => poner({ dosisTexto: ev.target.value })} placeholder="Dosis (200 mg)" aria-label="Dosis" />
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Tarjeta>
          )}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <Tarjeta titulo="Resultado (OMS 2006)">
            {!resultado || !clasificacion ? (
              <p className="p-5 text-sm text-tenue">{fueraDeEdad ? 'Fuera de la edad del programa.' : 'Escribe el peso y la talla para ver cómo va.'}</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 border-b border-borde px-5 py-3">
                  {g && (
                    <Insignia color={g.color} className="text-sm">
                      {g.texto}
                    </Insignia>
                  )}
                  {diagnosticos(clasificacion).map((d) => (
                    <span key={d.texto} className="text-sm font-medium" style={{ color: d.color }}>
                      {d.texto}
                    </span>
                  ))}
                </div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-borde">
                    {filas.map(({ k, conExceso }) => {
                      const z = resultado.z[k];
                      const marcado = resultado.marcas.includes(k);
                      return (
                        <tr key={k}>
                          <td className="px-5 py-2 text-tenue">{NOMBRE_INDICADOR[k]}</td>
                          <td
                            className="tabular px-5 py-2 text-right font-mono font-medium"
                            style={{
                              color: marcado ? '#6b665e' : colorZ(z, conExceso),
                            }}
                          >
                            {textoZ(z)}
                            {marcado && <span className="ml-1 text-xs">¿?</span>}
                          </td>
                        </tr>
                      );
                    })}
                    {resultado.imc !== null && (
                      <tr>
                        <td className="px-5 py-2 text-tenue">IMC</td>
                        <td className="tabular px-5 py-2 text-right font-mono">{resultado.imc.toFixed(1)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
                {(resultado.marcas.length > 0 || resultado.avisos.length > 0 || clasificacion.motivos.length > 0) && (
                  <ul className="space-y-1.5 border-t border-borde px-5 py-3 text-xs text-tenue">
                    {resultado.marcas.length > 0 && (
                      <li className="flex gap-1.5 text-amber-700">
                        <AlertTriangle className="size-3.5 shrink-0" />
                        Valor poco creíble en {resultado.marcas.map((m) => NOMBRE_INDICADOR[m].toLowerCase()).join(', ')}: revisa la medida o la fecha de nacimiento.
                      </li>
                    )}
                    {[...resultado.avisos, ...clasificacion.motivos].map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
            <p className="border-t border-borde px-5 py-2.5 text-xs text-tenue">El servidor vuelve a calcular al guardar; ese resultado es el que queda.</p>
          </Tarjeta>
          {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <Boton variante="secundario" onClick={() => navegar(-1)}>
              Cancelar
            </Boton>
            <Boton type="submit" cargando={guardando} disabled={fueraDeEdad || (!hayMedidas && !meds.some((m) => dosisDe(m.id).dar))}>
              {editando ? 'Guardar corrección' : 'Guardar control'}
            </Boton>
          </div>
          {!editando && usuario && (
            <p className="text-right text-xs text-tenue">
              Queda a nombre de {usuario.firstName} {usuario.lastName}.
            </p>
          )}
        </aside>
      </form>
    </>
  );
}
