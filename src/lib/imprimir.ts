export const escapar = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const BASE = `
  @page { size: A4 landscape; margin: 11mm 10mm 12mm; }
  * { box-sizing: border-box; }
  :root { color-scheme: light; }
  body { background: #fff; font: 10.5px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1c1a17; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; border-bottom: 2.5px solid #1c1a17; padding-bottom: 8px; margin-bottom: 10px; }
  header .marca { display: flex; align-items: center; gap: 14px; }
  header img { height: 36px; }
  h1 { font-size: 17px; margin: 0; letter-spacing: -.01em; }
  .sub { color: #6b665e; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { text-align: left; font-size: 8.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: #6b665e; border-bottom: 1px solid #c9c5bd; padding: 5px 6px; }
  td { border-bottom: 1px solid #e7e4de; padding: 6px; vertical-align: top; }
  tr { break-inside: avoid; }
  .d { text-align: right; } .m { font-family: ui-monospace, "SF Mono", Menlo, monospace; }
  .t { color: #6b665e; }
  footer { margin-top: 8px; display: flex; justify-content: space-between; color: #6b665e; font-size: 9px; }
`;

/**
 * Abre una hoja aparte con el logo, el título y el pie, y llama a imprimir. En el cuadro del navegador
 * se elige la impresora o "Guardar como PDF". Devuelve false si el navegador bloqueó la ventana.
 */
export function abrirHoja(o: { titulo: string; subtitulo?: string; derecha?: string; cuerpo: string; pie?: string; estilos?: string }) {
  const v = window.open('', '_blank', 'width=1100,height=800');
  if (!v) return false;
  const impreso = new Intl.DateTimeFormat('es-DO', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());
  v.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapar(o.titulo)}</title><style>${BASE}${o.estilos ?? ''}</style></head><body>
<header><div class="marca"><img src="${location.origin}/logo.webp" alt=""><div><h1>${escapar(o.titulo)}</h1>${o.subtitulo ? `<div class="sub">${escapar(o.subtitulo)}</div>` : ''}</div></div>${o.derecha ?? ''}</header>
${o.cuerpo}
<footer><span>${o.pie ? escapar(o.pie) : ''}</span><span>Impreso el ${escapar(impreso)} · Light a Candle APP</span></footer>
<script>window.onload = () => { window.focus(); window.print(); }; window.onafterprint = () => window.close();</script>
</body></html>`);
  v.document.close();
  return true;
}
