// Trazos de los marcos (lienzo 140×140, foto de radio 46). Cada uno es una lista
// de capas: { move, shapes }. `move` es cómo se mueve la capa (ver LookLayers.js);
// las figuras usan los colores de la pintura por letra: d fondo, x sombra, m color, l luz.
export const FRAME_BOX = 140;
export const FRAME_PHOTO = 92;

const f = (n) => +n.toFixed(1);
// Azar con semilla: el dibujo sale siempre igual.
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
const fill = (d, color, opacity = 1) => ({ d, fill: color, opacity });
const line = (d, color, width, opacity = 1) => ({ d, stroke: color, width, opacity });
const dot = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;

const T = 2 * Math.PI;
const C = FRAME_BOX / 2;
const polar = (r, a) => `${f(C + r * Math.cos(a))} ${f(C + r * Math.sin(a))}`;
function petals(count, inner, outer, twist) {
  const b = T / count;
  return Array.from({ length: count }, (_, i) => {
    const a = i * b;
    const h = outer * (i % 2 ? 0.93 : 1);
    return `M${polar(inner, a)}Q${polar((inner + h) / 2, a - b * 0.1)} ${polar(h, a + b * twist)}Q${polar((inner + h) / 2 + 2, a + b * 1.1)} ${polar(inner, a + b * 1.15)}Z`;
  }).join('');
}
function zigzag(rnd, count, inner, outer) {
  return `M${Array.from({ length: count }, (_, i) => polar(i % 2 ? outer * (0.93 + rnd() * 0.1) : inner, (i * T) / count)).join('L')}Z`;
}
const arc = (r, a, b) => `M${polar(r, a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${polar(r, b)}`;
function laurel() {
  const leaf = (a, s) => `M${polar(56, a)}Q${polar(69, a + s * 0.06)} ${polar(67, a + s * 0.27)}Q${polar(57, a + s * 0.24)} ${polar(56, a)}ZM${polar(55, a)}Q${polar(46, a + s * 0.1)} ${polar(50, a + s * 0.27)}Q${polar(57, a + s * 0.2)} ${polar(55, a)}Z`;
  let d = '';
  for (let i = 0; i < 8; i += 1) d += leaf(Math.PI / 2 + 0.22 + i * 0.29, 1) + leaf(Math.PI / 2 - 0.22 - i * 0.29, -1);
  return d;
}
const ring = (r, width, color) => line(dot(C, C, r), color, width);

const BUILD_FRAME = {
  llamas: () => [
    { move: 'turn', turn: 80, shapes: [fill(petals(18, 44, 68, 0.85), 'x')] },
    { move: 'turn', turn: -90, shapes: [fill(petals(16, 44, 61, 0.8), 'm')] },
    { move: 'turn', turn: 360 / 7, shapes: [fill(petals(14, 44, 54, 0.8), 'l'), ring(47.5, 3, 'l')] },
  ],
  rayos: () => {
    const rnd = seeded(3);
    return [
      { move: 'flashB', shapes: [fill(zigzag(rnd, 44, 50, 68), 'x')] },
      { move: 'flash', shapes: [line(zigzag(rnd, 36, 50, 64), 'l', 2)] },
      { shapes: [ring(49, 5, 'm'), ring(52, 1.2, 'l')] },
    ];
  },
  orbita: () => [
    { shapes: [ring(49, 3, 'm'), ring(61, 1.2, 'm')] },
    { move: 'turn', turn: 360, shapes: [line(arc(61, -1.7, -0.1), 'l', 4), fill(dot(131, 70, 7.5), 'l'), fill(dot(131, 70, 3), 'd')] },
    { move: 'turn', turn: -360, shapes: [line(arc(55, 1.2, 2.4), 'm', 3)] },
  ],
  laurel: () => [
    { shapes: [fill(laurel(), 'm'), ring(48, 4, 'l')] },
    { move: 'glow', shapes: [fill('M70 118l4 8l9 1l-6.5 6l1.5 7l-8-3.5l-8 3.5l1.5-7l-6.5-6l9-1Z', 'l')] },
  ],
};

const cache = new Map();
export function frameLayers(key) {
  if (!BUILD_FRAME[key]) return [];
  if (!cache.has(key)) cache.set(key, BUILD_FRAME[key]());
  return cache.get(key);
}
