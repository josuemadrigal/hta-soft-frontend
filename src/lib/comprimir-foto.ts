/**
 * Achica la foto en el dispositivo antes de subirla, para que suba rápido con poca señal: la endereza
 * según la cámara, la deja en 1600 px por el lado mayor y la pasa a JPEG. El servidor la vuelve a
 * comprimir (WebP de 1200 px), así que aquí basta con no mandar los 4–8 MB del celular.
 */
export const LADO_MAXIMO = 1600;

export function medidaReducida(ancho: number, alto: number, lado = LADO_MAXIMO) {
  const escala = Math.min(1, lado / Math.max(ancho, alto));
  return { ancho: Math.max(1, Math.round(ancho * escala)), alto: Math.max(1, Math.round(alto * escala)) };
}

export async function comprimirFoto(archivo: File, lado = LADO_MAXIMO, calidad = 0.8): Promise<Blob> {
  let imagen: ImageBitmap;
  try {
    imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo abrir la foto. Usa una foto JPG o PNG.');
  }
  const { ancho, alto } = medidaReducida(imagen.width, imagen.height, lado);
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d');
  if (!ctx) return archivo;
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', calidad));
  // Si el navegador no pudo, o la original ya pesaba menos, se manda la original.
  return blob && blob.size < archivo.size ? blob : archivo;
}

/** "84 KB", "1.2 MB" */
export const tamano = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
