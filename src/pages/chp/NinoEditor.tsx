import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { crearNino, editarNino, FUENTES, PARENTESCOS, refrescarChp, useNino, type DatosNino, type FichaNino, type FuenteFecha, type Parentesco } from '../../api/chp';
import { useComunidades } from '../../api/consultas';
import { edadEnDias, EDAD_MAXIMA_DIAS } from '../../chp/crecimiento/zscore';
import { edadEnPalabras, fechaDesdeEdad, MESES_MINIMO_EDAD_EN_ANIOS } from '../../chp/edad';
import { nombreNino } from '../../chp/presentacion';
import { SelectorFecha, ymd } from '../../components/SelectorFecha';
import { AreaTexto, Boton, Campo, Cargando, Casilla, EncabezadoPagina, Entrada, Segmentos, Selector, Tarjeta, Vacio } from '../../components/ui';
import { agregarPendiente, esFaltaDeConexion, nuevoId } from '../../offline/cola';

type Datos = {
  communityId: string;
  nombre: string;
  apellido: string;
  sexo: 'MALE' | 'FEMALE' | '';
  fuenteFecha: FuenteFecha;
  fechaNacimiento: string;
  anios: string;
  meses: string;
  tutorNombre: string;
  tutorParentesco: Parentesco | '';
  tutorTelefono: string;
  direccion: string;
  notas: string;
  consentimientoDatos: boolean;
};

/** /chp/ninos/nuevo y /chp/ninos/:id/editar */
export function NinoEditor() {
  const { id } = useParams();
  const consulta = useNino(Number(id ?? 0));
  if (id && consulta.isPending) return <Cargando forma="pagina" />;
  if (id && !consulta.data) return <Vacio titulo="Niño no encontrado" />;
  return <FormularioNino nino={consulta.data} />;
}

function FormularioNino({ nino }: { nino?: FichaNino }) {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const [params] = useSearchParams();
  // Desde una jornada: después del registro, el control con la fecha de la jornada y de vuelta a ella.
  const volver = params.get('volver')?.startsWith('/chp/') ? params.get('volver')! : null;
  const fechaJornada = params.get('fecha');
  const extra = volver ? `&volver=${encodeURIComponent(volver)}${fechaJornada ? `&fecha=${fechaJornada}` : ''}` : '';
  const comunidades = useComunidades();
  const hoy = ymd(new Date());
  const [error, setError] = useState<string | null>(null);

  const { register, handleSubmit, control, watch, formState } = useForm<Datos>({
    defaultValues: nino
      ? {
          communityId: String(nino.communityId),
          nombre: nino.nombre,
          apellido: nino.apellido,
          sexo: nino.sexo,
          fuenteFecha: nino.fuenteFecha,
          fechaNacimiento: nino.fechaNacimiento.slice(0, 10),
          // La edad que se dijo entonces; al editar se puede volver a calcular desde otra.
          anios: '',
          meses: '',
          tutorNombre: nino.tutorNombre ?? '',
          tutorParentesco: nino.tutorParentesco ?? '',
          tutorTelefono: nino.tutorTelefono ?? '',
          direccion: nino.direccion ?? '',
          notas: nino.notas ?? '',
          consentimientoDatos: nino.consentimientoDatos,
        }
      : {
          communityId: params.get('batey') ?? '',
          nombre: '',
          apellido: '',
          sexo: '',
          fuenteFecha: 'ACTA',
          fechaNacimiento: '',
          anios: '',
          meses: '',
          tutorNombre: '',
          tutorParentesco: 'MADRE',
          tutorTelefono: '',
          direccion: '',
          notas: '',
          consentimientoDatos: false,
        },
  });
  const e = formState.errors;
  const fuente = watch('fuenteFecha');
  const aproximada = fuente === 'EDAD_APROXIMADA';
  const anios = watch('anios');
  const meses = watch('meses');
  const fechaElegida = watch('fechaNacimiento');

  /** La fecha que quedará: la escrita, o la calculada con la edad dicha hoy. */
  let estimada: { fecha: string; error?: string } | null = null;
  if (aproximada && (anios !== '' || meses !== '')) {
    try {
      const r = fechaDesdeEdad(
        {
          anios: anios === '' ? null : Number(anios),
          meses: meses === '' ? null : Number(meses),
        },
        hoy,
      );
      estimada = { fecha: r.fechaNacimiento };
    } catch (err) {
      estimada = {
        fecha: '',
        error: err instanceof Error ? err.message : 'Edad no válida',
      };
    }
  }
  const fechaFinal = aproximada ? (estimada?.fecha ?? (nino?.fuenteFecha === 'EDAD_APROXIMADA' ? nino.fechaNacimiento.slice(0, 10) : '')) : fechaElegida;
  const edadHoy = fechaFinal ? edadEnDias(fechaFinal, new Date()) : null;

  const guardar = useMutation({
    mutationFn: async (d: Datos) => {
      setError(null);
      const texto = (s: string) => (s.trim() ? s.trim() : null);
      const datos: DatosNino = {
        communityId: Number(d.communityId),
        nombre: d.nombre.trim(),
        apellido: d.apellido.trim(),
        sexo: d.sexo as 'MALE' | 'FEMALE',
        fuenteFecha: d.fuenteFecha,
        tutorNombre: texto(d.tutorNombre),
        tutorParentesco: d.tutorParentesco || null,
        tutorTelefono: texto(d.tutorTelefono),
        direccion: texto(d.direccion),
        notas: texto(d.notas),
        consentimientoDatos: d.consentimientoDatos,
      };
      if (d.fuenteFecha === 'EDAD_APROXIMADA') {
        if (d.anios !== '' || d.meses !== '')
          datos.edadAproximada = {
            anios: d.anios === '' ? undefined : Number(d.anios),
            meses: d.meses === '' ? undefined : Number(d.meses),
            dichaEn: hoy,
          };
      } else datos.fechaNacimiento = d.fechaNacimiento;

      if (nino) {
        const r = await editarNino(nino.id, datos);
        refrescarChp(cliente, nino.id);
        toast.success(r.controlesRecalculados ? `Datos guardados. Se recalcularon ${r.controlesRecalculados} controles con la nueva fecha.` : 'Datos guardados');
        navegar(`/chp/ninos/${nino.id}`, { replace: true });
        return;
      }
      // Nuevo: con su clienteId, para que un reenvío no lo duplique y para registrarle el control sin internet.
      datos.clienteId = nuevoId();
      const guardarSinInternet = async () => {
        await agregarPendiente({
          id: datos.clienteId!,
          tipo: 'chp-nino',
          ruta: '/chp/ninos',
          metodo: 'POST',
          cuerpo: datos,
          resumen: {
            enlace: `/chp/control?pendiente=${datos.clienteId}`,
            paciente: `${datos.nombre} ${datos.apellido}`,
            detalle: 'Niño nuevo',
          },
        });
        toast.success('Sin conexión: el niño quedó guardado en este dispositivo. Ya puedes registrarle el control.');
        navegar(`/chp/control?pendiente=${datos.clienteId}${extra}`, { replace: true });
      };
      if (!navigator.onLine) return guardarSinInternet();
      try {
        const n = await crearNino(datos);
        refrescarChp(cliente);
        toast.success(`Registrado con el código ${n.codigo}`);
        navegar(`/chp/control?nino=${n.id}${extra}`, { replace: true });
      } catch (err) {
        if (esFaltaDeConexion(err)) return guardarSinInternet();
        throw err;
      }
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'No se pudo guardar'),
  });

  return (
    <>
      <EncabezadoPagina
        titulo={nino ? nombreNino(nino) : 'Nuevo niño'}
        descripcion={nino ? `Código ${nino.codigo}` : 'CHP · de 0 a 5 años'}
        volver={{
          a: nino ? `/chp/ninos/${nino.id}` : (volver ?? '/chp'),
          texto: nino ? 'Ficha' : volver ? 'Jornada' : 'Niños',
        }}
      />
      <form onSubmit={handleSubmit((d) => guardar.mutate(d))} className="max-w-3xl space-y-4" noValidate>
        <Tarjeta titulo="Niño">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Campo etiqueta="Nombres" error={e.nombre && 'Requerido'}>
              <Entrada
                {...register('nombre', {
                  required: true,
                  validate: (v) => !!v.trim(),
                })}
                aria-invalid={!!e.nombre}
                autoFocus={!nino}
              />
            </Campo>
            <Campo etiqueta="Apellidos" error={e.apellido && 'Requerido'}>
              <Entrada
                {...register('apellido', {
                  required: true,
                  validate: (v) => !!v.trim(),
                })}
                aria-invalid={!!e.apellido}
              />
            </Campo>
            <Campo etiqueta="Sexo" grupo error={e.sexo && 'Elige uno: las tablas de la OMS son por sexo'}>
              <Controller
                control={control}
                name="sexo"
                rules={{ required: true }}
                render={({ field }) => (
                  <Segmentos
                    etiqueta="Sexo"
                    valor={field.value}
                    alCambiar={field.onChange}
                    invalido={!!e.sexo}
                    opciones={[
                      { value: 'FEMALE', label: 'Niña' },
                      { value: 'MALE', label: 'Niño' },
                    ]}
                  />
                )}
              />
            </Campo>
            <Campo etiqueta="Batey" error={e.communityId && 'Elige el batey'}>
              <Selector
                vacio="Elegir…"
                opciones={(comunidades.data ?? []).map((c) => ({
                  value: c.id,
                  label: c.name,
                }))}
                {...register('communityId', { required: true })}
                aria-invalid={!!e.communityId}
              />
            </Campo>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Fecha de nacimiento">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Campo etiqueta="¿De dónde sale?" className="sm:col-span-2">
              <Selector
                opciones={(Object.keys(FUENTES) as FuenteFecha[]).map((f) => ({
                  value: f,
                  label: FUENTES[f],
                }))}
                {...register('fuenteFecha')}
              />
            </Campo>
            {!aproximada ? (
              <Campo etiqueta="Fecha de nacimiento" error={e.fechaNacimiento && (e.fechaNacimiento.message || 'Requerida')}>
                <Controller
                  control={control}
                  name="fechaNacimiento"
                  rules={{
                    validate: (v) => {
                      if (aproximada) return true;
                      if (!v) return 'Requerida';
                      if (v > hoy) return 'No puede ser una fecha futura';
                      return true;
                    },
                  }}
                  render={({ field }) => <SelectorFecha empezarPorAnio value={field.value} onChange={field.onChange} max={hoy} aria-invalid={!!e.fechaNacimiento} aria-label="Fecha de nacimiento" />}
                />
              </Campo>
            ) : (
              <>
                <p className="text-sm text-tenue sm:col-span-2">
                  La edad que dice el tutor hoy. Se guarda una fecha estimada (a la mitad de ese mes o de ese año de vida) y los controles se marcan como de edad aproximada. Si después aparece el
                  acta, cambia la fuente y escribe la fecha real: los controles se recalculan.
                </p>
                <Campo etiqueta="Años" error={e.anios && 'Entre 0 y 5'}>
                  <Entrada
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={5}
                    {...register('anios', {
                      validate: (v) => v === '' || (Number(v) >= 0 && Number(v) <= 5),
                    })}
                  />
                </Campo>
                <Campo etiqueta="Meses" ayuda={`A los menores de ${MESES_MINIMO_EDAD_EN_ANIOS / 12} años, pregúntale los meses.`} error={e.meses && 'Entre 0 y 59'}>
                  <Entrada
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={59}
                    {...register('meses', {
                      validate: (v) => v === '' || (Number(v) >= 0 && Number(v) <= 59),
                    })}
                  />
                </Campo>
                {estimada?.error && <p className="text-sm text-red-600 sm:col-span-2">{estimada.error}</p>}
              </>
            )}
            {fechaFinal && edadHoy !== null && (
              <p className={`text-sm sm:col-span-2 ${edadHoy > EDAD_MAXIMA_DIAS || edadHoy < 0 ? 'text-red-600' : 'text-tenue'}`}>
                {edadHoy < 0
                  ? 'Esa fecha es futura.'
                  : edadHoy > EDAD_MAXIMA_DIAS
                    ? 'Ya cumplió 5 años: CHP es de 0 a 5 años.'
                    : `${aproximada ? 'Nacido alrededor del' : 'Nacido el'} ${new Date(`${fechaFinal}T12:00:00`).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' })} · hoy tiene ${edadEnPalabras(edadHoy)}.`}
              </p>
            )}
          </div>
        </Tarjeta>

        <Tarjeta titulo="Tutor y contacto">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Campo etiqueta="Nombre del tutor">
              <Entrada {...register('tutorNombre')} />
            </Campo>
            <Campo etiqueta="Parentesco">
              <Selector vacio="—" opciones={(Object.keys(PARENTESCOS) as Parentesco[]).map((p) => ({ value: p, label: PARENTESCOS[p] }))} {...register('tutorParentesco')} />
            </Campo>
            <Campo etiqueta="Teléfono">
              <Entrada type="tel" inputMode="tel" {...register('tutorTelefono')} />
            </Campo>
            <Campo etiqueta="Casa o dirección">
              <Entrada {...register('direccion')} />
            </Campo>
            <Campo etiqueta="Notas" className="sm:col-span-2">
              <AreaTexto {...register('notas')} />
            </Campo>
            <Casilla etiqueta="El tutor autorizó guardar los datos del niño" className="sm:col-span-2" {...register('consentimientoDatos')} />
          </div>
        </Tarjeta>

        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={() => navegar(-1)}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={guardar.isPending} disabled={!!estimada?.error || (aproximada && !fechaFinal) || (edadHoy !== null && (edadHoy < 0 || edadHoy > EDAD_MAXIMA_DIAS) && !nino)}>
            {nino ? 'Guardar' : 'Registrar y tomar medidas'}
          </Boton>
        </div>
      </form>
    </>
  );
}
