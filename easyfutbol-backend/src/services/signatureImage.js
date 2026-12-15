// Foto de una firma (folio blanco, boli oscuro) → PNG con fondo transparente,
// recortado a la firma. La app la pinta en dorado (tintColor), así que aquí
// solo importa la transparencia: blanco puro con la tinta como opacidad.
// Todo en JavaScript (jpeg-js + pngjs), sin dependencias nativas.
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

export class SignatureImageError extends Error {}

const MAX_SIDE = 1600;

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

// Tono del papel en cada punto: las fotos de móvil tienen sombras y el folio no
// es igual de blanco en toda la foto. Se toma el valor más claro de cada bloque
// (los trazos son más finos que un bloque, así que el máximo es papel), se
// suaviza y se interpola. Dividiendo por él, el papel queda blanco en toda la foto.
function paperLevel(w, h, lum) {
  const b = Math.max(8, Math.round(Math.max(w, h) / 30));
  const gw = Math.ceil(w / b); const gh = Math.ceil(h / b);
  let grid = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      let m = 0;
      for (let y = gy * b; y < Math.min(h, (gy + 1) * b); y += 1) {
        for (let x = gx * b; x < Math.min(w, (gx + 1) * b); x += 1) if (lum[y * w + x] > m) m = lum[y * w + x];
      }
      grid[gy * gw + gx] = m;
    }
  }
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy += 1) {
      for (let gx = 0; gx < gw; gx += 1) {
        let sum = 0; let n = 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
          const yy = gy + dy; const xx = gx + dx;
          if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) { sum += grid[yy * gw + xx]; n += 1; }
        }
        next[gy * gw + gx] = sum / n;
      }
    }
    grid = next;
  }
  const level = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / b - 0.5)); const y0 = Math.floor(fy); const y1 = Math.min(gh - 1, y0 + 1); const ty = fy - y0;
    for (let x = 0; x < w; x += 1) {
      const fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / b - 0.5)); const x0 = Math.floor(fx); const x1 = Math.min(gw - 1, x0 + 1); const tx = fx - x0;
      const top = grid[y0 * gw + x0] * (1 - tx) + grid[y0 * gw + x1] * tx;
      const bottom = grid[y1 * gw + x0] * (1 - tx) + grid[y1 * gw + x1] * tx;
      level[y * w + x] = Math.max(1, top * (1 - ty) + bottom * ty);
    }
  }
  return level;
}

/** Devuelve { png: Buffer, width, height }. Lanza SignatureImageError si no parece una firma. */
export function processSignaturePhoto(buffer, mimetype) {
  const { w, h, lum: raw } = luminance(decode(buffer, mimetype));
  // Sin sombras: cada punto relativo al papel que tiene alrededor (papel = 255).
  const level = paperLevel(w, h, raw);
  const lum = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i += 1) lum[i] = Math.min(255, (raw[i] / level[i]) * 255);
  const paper = percentile(lum, 0.8);
  const ink = percentile(lum, 0.004);
  if (paper - ink < 60) throw new SignatureImageError('No se distingue la firma del fondo. Firma con boli oscuro en un folio blanco y haz la foto con buena luz.');

  // Opacidad: 0 en el papel, 1 en la tinta, con una rampa suave (bordes sin dientes).
  const hi = paper - 18;
  const lo = ink + (paper - ink) * 0.25;
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < alpha.length; i += 1) {
    const a = (hi - lum[i]) / (hi - lo);
    alpha[i] = a <= 0.12 ? 0 : Math.min(1, a);
  }

  // Solo cuentan los trazos: zonas de tinta conectadas de un tamaño mínimo (2 % de
  // la mayor, para no perder el punto de una i). Los puntitos sueltos de la textura
  // del papel se borran y no agrandan el recorte.
  const label = new Int32Array(w * h).fill(-1);
  const sizes = [];
  const touchesEdge = [];
  const stack = [];
  for (let start = 0; start < alpha.length; start += 1) {
    if (alpha[start] <= 0.4 || label[start] !== -1) continue;
    const id = sizes.length;
    let size = 0;
    let edge = false;
    label[start] = id; stack.push(start);
    while (stack.length) {
      const i = stack.pop(); size += 1;
      const x = i % w; const y = (i - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (alpha[j] > 0.4 && label[j] === -1) { label[j] = id; stack.push(j); }
      }
    }
    sizes.push(size);
    touchesEdge.push(edge);
  }
  // Lo que toca el borde de la foto (la mesa, la sombra de una esquina) tampoco
  // cuenta, salvo que no haya nada más (una firma recortada muy justa).
  const inside = sizes.some((v, id) => !touchesEdge[id] && v >= 6);
  const candidate = (id) => !inside || !touchesEdge[id];
  const biggest = sizes.reduce((m, v, id) => (candidate(id) ? Math.max(m, v) : m), 0);
  const keepId = sizes.map((v, id) => candidate(id) && v >= Math.max(6, biggest * 0.02));
  // Se conservan los trazos y su borde suave (2 px alrededor); lo demás, transparente.
  const keep = new Uint8Array(w * h);
  let inked = 0;
  let minX = w; let minY = h; let maxX = -1; let maxY = -1;
  for (let i = 0; i < alpha.length; i += 1) {
    if (label[i] < 0 || !keepId[label[i]]) continue;
    inked += 1;
    const x = i % w; const y = (i - x) / w;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
      const nx = x + dx; const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) keep[ny * w + nx] = 1;
    }
  }
  for (let i = 0; i < alpha.length; i += 1) if (!keep[i]) alpha[i] = 0;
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
