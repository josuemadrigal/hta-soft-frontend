import { useQueryClient } from '@tanstack/react-query';
import { Camera, ImagePlus, Pencil, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { editarFotoChp, eliminarFotoChp, refrescarChp, subirFotoChp, type FichaNino, type FotoChp } from '../../api/chp';
import { useConfirmar } from '../../components/confirmar';
import { AreaTexto, Boton, Campo, Entrada, Tarjeta } from '../../components/ui';
import { comprimirFoto, tamano } from '../../lib/comprimir-foto';
import { fechaDia } from '../../lib/formato';

/** Hoy en RD (YYYY-MM-DD). */
const hoyRD = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);

/** Las fotos del niño en su ficha: cuadrícula, agregar (comprimida) y verla en grande. */
export function FotosNino({ n, puedeRegistrar }: { n: FichaNino; puedeRegistrar: boolean }) {
  const fotos = n.fotos ?? [];
  const [nueva, setNueva] = useState<File | null>(null);
  const [abierta, setAbierta] = useState<FotoChp | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  return (
    <Tarjeta
      titulo={`Fotos (${fotos.length})`}
      accion={
        puedeRegistrar &&
        !nueva && (
          <Boton variante="secundario" icono={<ImagePlus className="size-4" />} onClick={() => entrada.current?.click()}>
            Agregar foto
          </Boton>
        )
      }
    >
      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setNueva(f);
        }}
      />
      {nueva && <FormularioFoto n={n} archivo={nueva} cerrar={() => setNueva(null)} />}
      {fotos.length === 0 ? (
        !nueva && (
          <p className="flex items-center gap-2 p-5 text-sm text-tenue">
            <Camera className="size-4" /> Sin fotos todavía.
          </p>
        )
      ) : (
        <ul className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 lg:grid-cols-4">
          {fotos.map((f) => (
            <li key={f.id}>
              <button onClick={() => setAbierta(f)} className="group block w-full text-left">
                <img src={f.url} alt={f.comentario ?? `Foto del ${fechaDia(f.fecha)}`} loading="lazy" className="aspect-square w-full rounded-lg bg-fondo object-cover group-hover:opacity-90" />
                <span className="mt-1 block text-xs font-medium">{fechaDia(f.fecha)}</span>
                {f.comentario && <span className="line-clamp-2 block text-xs text-tenue">{f.comentario}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {abierta && <VerFoto n={n} foto={abierta} puedeRegistrar={puedeRegistrar} cerrar={() => setAbierta(null)} />}
    </Tarjeta>
  );
}

function FormularioFoto({ n, archivo, cerrar }: { n: FichaNino; archivo: File; cerrar: () => void }) {
  const cliente = useQueryClient();
  const [fecha, setFecha] = useState(hoyRD());
  const [comentario, setComentario] = useState('');
  const [guardando, setGuardando] = useState(false);
  const vista = useVista(archivo);

  const guardar = async () => {
    setGuardando(true);
    try {
      const comprimida = await comprimirFoto(archivo);
      const f = await subirFotoChp(n.id, comprimida, { fecha, comentario });
      refrescarChp(cliente, n.id);
      toast.success(`Foto guardada (${tamano(f.bytes)})`);
      cerrar();
    } catch (e) {
      toast.error(navigator.onLine ? (e instanceof Error ? e.message : 'No se pudo guardar la foto') : 'Hace falta internet para subir fotos');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-4 border-b border-borde p-5">
      {vista && <img src={vista} alt="Foto nueva" className="h-40 w-40 rounded-lg bg-fondo object-cover" />}
      <div className="flex min-w-60 flex-1 flex-col gap-3">
        <Campo etiqueta="Fecha de la foto">
          <Entrada type="date" value={fecha} max={hoyRD()} min={n.fechaNacimiento.slice(0, 10)} onChange={(e) => setFecha(e.target.value)} />
        </Campo>
        <Campo etiqueta="Comentario" ayuda="Opcional: qué se quiere ver en la foto.">
          <AreaTexto rows={2} maxLength={500} value={comentario} onChange={(e) => setComentario(e.target.value)} />
        </Campo>
        <div className="flex gap-2">
          <Boton cargando={guardando} disabled={!fecha} onClick={() => void guardar()}>
            Guardar foto
          </Boton>
          <Boton variante="fantasma" disabled={guardando} onClick={cerrar}>
            Cancelar
          </Boton>
        </div>
        <p className="text-xs text-tenue">Se guarda comprimida (unos 100 KB) y sin la ubicación del teléfono.</p>
      </div>
    </div>
  );
}

function VerFoto({ n, foto, puedeRegistrar, cerrar }: { n: FichaNino; foto: FotoChp; puedeRegistrar: boolean; cerrar: () => void }) {
  const cliente = useQueryClient();
  const confirmar = useConfirmar();
  const [editando, setEditando] = useState(false);
  const [fecha, setFecha] = useState(foto.fecha.slice(0, 10));
  const [comentario, setComentario] = useState(foto.comentario ?? '');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [cerrar]);

  const guardar = async () => {
    setGuardando(true);
    try {
      await editarFotoChp(foto.id, { fecha, comentario });
      refrescarChp(cliente, n.id);
      toast.success('Foto corregida');
      cerrar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo corregir');
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    const ok = await confirmar({ titulo: `¿Quitar la foto del ${fechaDia(foto.fecha)}?`, mensaje: 'Se borra del servidor y no se puede recuperar.', confirmar: 'Quitar' });
    if (!ok) return;
    try {
      await eliminarFotoChp(foto.id);
      refrescarChp(cliente, n.id);
      toast.success('Foto quitada');
      cerrar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo quitar');
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Foto del niño" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={cerrar}>
      <div className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-superficie" onClick={(e) => e.stopPropagation()}>
        <div className="relative min-h-0 flex-1 bg-black">
          <img src={foto.url} alt={foto.comentario ?? `Foto del ${fechaDia(foto.fecha)}`} className="mx-auto max-h-[70vh] w-auto object-contain" />
          <button onClick={cerrar} className="absolute top-2 right-2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>
        {editando ? (
          <div className="flex flex-col gap-3 p-4">
            <Campo etiqueta="Fecha de la foto">
              <Entrada type="date" value={fecha} max={hoyRD()} min={n.fechaNacimiento.slice(0, 10)} onChange={(e) => setFecha(e.target.value)} />
            </Campo>
            <Campo etiqueta="Comentario">
              <AreaTexto rows={2} maxLength={500} value={comentario} onChange={(e) => setComentario(e.target.value)} />
            </Campo>
            <div className="flex gap-2">
              <Boton cargando={guardando} disabled={!fecha} onClick={() => void guardar()}>
                Guardar
              </Boton>
              <Boton variante="fantasma" disabled={guardando} onClick={() => setEditando(false)}>
                Cancelar
              </Boton>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-start gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{fechaDia(foto.fecha)}</p>
              {foto.comentario && <p className="text-sm whitespace-pre-line">{foto.comentario}</p>}
              <p className="mt-1 text-xs text-tenue">
                {[foto.subidaPor && `Subida por ${foto.subidaPor}`, `${foto.ancho}×${foto.alto}`, tamano(foto.bytes)].filter(Boolean).join(' · ')}
              </p>
            </div>
            {puedeRegistrar && (
              <div className="flex gap-1">
                <Boton variante="secundario" icono={<Pencil className="size-4" />} onClick={() => setEditando(true)}>
                  Corregir
                </Boton>
                <Boton variante="fantasma" icono={<Trash2 className="size-4" />} onClick={() => void borrar()} aria-label="Quitar foto">
                  Quitar
                </Boton>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** URL temporal para ver la foto elegida antes de subirla. */
function useVista(archivo: File) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(archivo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [archivo]);
  return url;
}
