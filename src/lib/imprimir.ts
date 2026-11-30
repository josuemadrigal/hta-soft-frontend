const escapar = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export type ColumnaImpresion = { titulo: string; derecha?: boolean; mono?: boolean };

/**
 * Imprime una lista en una hoja aparte (con el logo, el título y la fecha). En el cuadro de impresión
 * del navegador se puede elegir "Guardar como PDF". Solo sale lo que se pasa: la lista ya filtrada.
 */
export function imprimirLista(o: { titulo: string; subtitulo?: string; columnas: ColumnaImpresion[]; filas: unknown[][] }) {
  const v = window.open('', '_blank', 'width=1000,height=800');
  if (!v) return false;
  const impreso = new Intl.DateTimeFormat('es-DO', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());
  const celda = (x: unknown, c: ColumnaImpresion) => `<td class="${c.derecha ? 'd' : ''} ${c.mono ? 'm' : ''}">${escapar(x)}</td>`;
  v.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapar(o.titulo)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font: 11px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: #1c1a17; margin: 0; }
  header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #1c1a17; padding-bottom: 8px; margin-bottom: 10px; }
  header img { height: 34px; }
  h1 { font-size: 16px; margin: 0; }
  .sub { color: #6b665e; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .03em; color: #6b665e; border-bottom: 1px solid #c9c5bd; padding: 5px 6px; }
  td { border-bottom: 1px solid #e7e4de; padding: 5px 6px; vertical-align: top; }
  tr { break-inside: avoid; }
  thead { display: table-header-group; }
  .d { text-align: right; } .m { font-family: ui-monospace, Menlo, monospace; }
  footer { margin-top: 8px; color: #6b665e; font-size: 10px; }
</style></head><body>
<header><img src="${location.origin}/logo.webp" alt=""><div><h1>${escapar(o.titulo)}</h1>${o.subtitulo ? `<div class="sub">${escapar(o.subtitulo)}</div>` : ''}</div></header>
<table><thead><tr><th>#</th>${o.columnas.map((c) => `<th class="${c.derecha ? 'd' : ''}">${escapar(c.titulo)}</th>`).join('')}</tr></thead>
<tbody>${o.filas.map((f, i) => `<tr><td class="d">${i + 1}</td>${f.map((x, j) => celda(x, o.columnas[j])).join('')}</tr>`).join('')}</tbody></table>
<footer>${o.filas.length} ${o.filas.length === 1 ? 'paciente' : 'pacientes'} · Impreso el ${escapar(impreso)} · Light a Candle APP</footer>
<script>window.onload = () => { window.focus(); window.print(); }; window.onafterprint = () => window.close();</script>
</body></html>`);
  v.document.close();
  return true;
}
