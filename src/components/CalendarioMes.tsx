import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { cn } from '../lib/formato';
import { Boton, Tarjeta } from './ui';

/** Algo que se pinta en el calendario: un día (`fecha`) o varios (`fecha` a `hasta`), con un enlace o una acción. */
export type ItemCalendario = {
  clave: string;
  fecha: string;
  hasta?: string;
  texto: string;
  /** Lo que sale al pasar el ratón */
  detalle?: string;
  color: string;
  tachado?: boolean;
  a?: string;
  alAbrir?: () => void;
};

const ymdLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtMes = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric' });

/** El mes que se está viendo, guardado en la dirección (?mes=2026-12) para que «atrás» vuelva al mismo. */
export function useMesDelCalendario() {
  const [params, setParams] = useSearchParams();
  const ahora = new Date();
  const [anio, mes] = (params.get('mes') ?? `${ahora.getFullYear()}-${ahora.getMonth() + 1}`).split('-').map(Number);
  const primero = new Date(anio, mes - 1, 1);
  const ultimo = new Date(anio, mes, 0);
  const cambiar = (delta: number) => {
    const d = new Date(anio, mes - 1 + delta, 1);
    setParams((p) => (p.set('mes', `${d.getFullYear()}-${d.getMonth() + 1}`), p), { replace: true });
  };
  const irAHoy = () => setParams((p) => (p.delete('mes'), p), { replace: true });
  return { anio, mes, primero, ultimo, desde: ymdLocal(primero), hasta: ymdLocal(ultimo), cambiar, irAHoy };
}

/**
 * Un mes en cuadrícula (semanas desde el lunes). `alElegirDia`: al hacer clic en un día (por ejemplo, para
 * planificar); `puedeElegir` dice en cuáles.
 */
export function CalendarioMes({
  mes,
  items,
  alElegirDia,
  puedeElegir,
  textoElegir = '+ Agregar',
  accion,
  pie,
}: {
  mes: ReturnType<typeof useMesDelCalendario>;
  items: ItemCalendario[];
  alElegirDia?: (ymd: string) => void;
  puedeElegir?: (ymd: string) => boolean;
  textoElegir?: string;
  accion?: ReactNode;
  pie?: ReactNode;
}) {
  const { anio, mes: m, primero, ultimo } = mes;
  const hoy = ymdLocal(new Date());
  const celdas = useMemo(() => {
    const inicio = (primero.getDay() + 6) % 7;
    const dias: (Date | null)[] = Array.from({ length: inicio }, () => null);
    for (let d = 1; d <= ultimo.getDate(); d++) dias.push(new Date(anio, m - 1, d));
    while (dias.length % 7) dias.push(null);
    return dias;
  }, [anio, m]); // eslint-disable-line react-hooks/exhaustive-deps

  const porDia = new Map<string, ItemCalendario[]>();
  for (const it of items) {
    const fin = it.hasta && it.hasta > it.fecha ? it.hasta : it.fecha;
    for (let d = new Date(`${it.fecha}T12:00:00`); ymdLocal(d) <= fin; d.setDate(d.getDate() + 1)) porDia.set(ymdLocal(d), [...(porDia.get(ymdLocal(d)) ?? []), it]);
  }

  return (
    <Tarjeta
      titulo={fmtMes.format(primero).replace(/^./, (c) => c.toUpperCase())}
      accion={
        <div className="flex items-center gap-1">
          {accion}
          <Boton variante="fantasma" className="h-8 px-2" onClick={() => mes.cambiar(-1)} aria-label="Mes anterior">
            <ChevronLeft className="size-4" />
          </Boton>
          <Boton variante="fantasma" className="h-8 px-2 text-xs" onClick={mes.irAHoy}>
            Hoy
          </Boton>
          <Boton variante="fantasma" className="h-8 px-2" onClick={() => mes.cambiar(1)} aria-label="Mes siguiente">
            <ChevronRight className="size-4" />
          </Boton>
        </div>
      }
    >
      <div className="grid grid-cols-7 border-b border-borde text-center text-[11px] text-tenue uppercase">
        {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {celdas.map((d, i) => {
          if (!d) return <div key={i} className="min-h-24 border-r border-b border-borde bg-fondo/50 [&:nth-child(7n)]:border-r-0" />;
          const clave = ymdLocal(d);
          const suyos = porDia.get(clave) ?? [];
          const elegible = !!alElegirDia && (puedeElegir?.(clave) ?? true);
          return (
            <div
              key={i}
              onClick={() => elegible && alElegirDia!(clave)}
              className={cn('group min-h-24 border-r border-b border-borde p-1.5 [&:nth-child(7n)]:border-r-0', elegible && 'cursor-pointer hover:bg-marca-50')}
            >
              <span className={cn('inline-grid size-6 place-items-center rounded-full text-xs', clave === hoy ? 'bg-tinta font-semibold text-white' : 'text-tenue')}>{d.getDate()}</span>
              <div className="mt-1 space-y-1">
                {suyos.map((it) => {
                  const clase = cn('block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium', it.tachado && 'line-through opacity-70');
                  const estilo = { backgroundColor: `${it.color}1f`, color: it.color };
                  return it.a ? (
                    <Link key={it.clave} to={it.a} onClick={(e) => e.stopPropagation()} title={it.detalle ?? it.texto} className={clase} style={estilo}>
                      {it.texto}
                    </Link>
                  ) : (
                    <button
                      key={it.clave}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        it.alAbrir?.();
                      }}
                      title={it.detalle ?? it.texto}
                      className={clase}
                      style={estilo}
                    >
                      {it.texto}
                    </button>
                  );
                })}
                {elegible && <span className="hidden text-[11px] text-tenue group-hover:block">{textoElegir}</span>}
              </div>
            </div>
          );
        })}
      </div>
      {pie}
    </Tarjeta>
  );
}
