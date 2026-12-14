// Foto de una firma (folio blanco, boli oscuro) → PNG con fondo transparente,
// recortado a la firma. La app la pinta en dorado (tintColor), así que aquí
// solo importa la transparencia: blanco puro con la tinta como opacidad.
// Todo en JavaScript (jpeg-js + pngjs), sin dependencias nativas.
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

export class SignatureImageError extends Error {}

const MAX_SIDE = 900;

function decode(buffer, mimetype) {
  try {
    if (mimetype === 'image/png') {
      const png = PNG.sync.read(buffer);
      return { width: png.width, height: png.height, data: png.data };
    }
    return jpeg.decode(buffer, { useTArray: true, maxMemoryUsageInMB: 256, maxResolutionInMP: 60 });
  } catch {
    throw new SignatureImageError('No se pudo leer la foto. Prueba con otra (jpg o png).');
  }
}

// Luminancia (0-255) reducida a como mucho MAX_SIDE de lado, promediando píxeles.
// Lo transparente de un PNG cuenta como papel blanco.
function luminance({ width, height, data }) {
  const k = Math.max(1, Math.ceil(Math.max(width, height) / MAX_SIDE));
  const w = Math.max(1, Math.floor(width / k));
  const h = Math.max(1, Math.floor(height / k));
  const lum = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < k; dy += 1) {
        for (let dx = 0; dx < k; dx += 1) {
          const i = ((y * k + dy) * width + (x * k + dx)) * 4;
          const a = data[i + 3] / 255;
          const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          sum += l * a + 255 * (1 - a);
        }
      }
      lum[y * w + x] = sum / (k * k);
    }
  }
  return { w, h, lum };
}

function percentile(values, p) {
  const hist = new Uint32Array(256);
  for (const v of values) hist[Math.min(255, Math.max(0, Math.round(v)))] += 1;
  const target = values.length * p;
  let acc = 0;
  for (let i = 0; i < 256; i += 1) { acc += hist[i]; if (acc >= target) return i; }
  return 255;
}

/** Devuelve { png: Buffer, width, height }. Lanza SignatureImageError si no parece una firma. */
export function processSignaturePhoto(buffer, mimetype) {
  const { w, h, lum } = luminance(decode(buffer, mimetype));
  const paper = percentile(lum, 0.8);
  const ink = percentile(lum, 0.004);
  if (paper - ink < 60) throw new SignatureImageError('No se distingue la firma del fondo. Firma con boli oscuro en un folio blanco y haz la foto con buena luz.');

  // Opacidad: 0 en el papel, 1 en la tinta, con una rampa suave (bordes sin dientes).
  const hi = paper - 18;
  const lo = ink + (paper - ink) * 0.25;
  const alpha = new Float32Array(w * h);
  let inked = 0;
  let minX = w; let minY = h; let maxX = -1; let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      let a = (hi - lum[i]) / (hi - lo);
      a = a <= 0.12 ? 0 : Math.min(1, a);
      alpha[i] = a;
      if (a > 0.4) {
        inked += 1;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  const share = inked / (w * h);
  if (share < 0.002 || maxX < 0) throw new SignatureImageError('No vemos ninguna firma en la foto. Acércate más y que la firma ocupe casi toda la imagen.');
  if (share > 0.3) throw new SignatureImageError('La foto tiene demasiadas zonas oscuras. Usa un folio blanco, sin sombras y que solo salga la firma.');

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04) + 2;
  const x0 = Math.max(0, minX - pad); const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w - 1, maxX + pad); const y1 = Math.min(h - 1, maxY + pad);
  const out = new PNG({ width: x1 - x0 + 1, height: y1 - y0 + 1 });
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const o = ((y - y0) * out.width + (x - x0)) * 4;
      out.data[o] = 255; out.data[o + 1] = 255; out.data[o + 2] = 255;
      out.data[o + 3] = Math.round(alpha[y * w + x] * 255);
    }
  }
  return { png: PNG.sync.write(out), width: out.width, height: out.height };
}
