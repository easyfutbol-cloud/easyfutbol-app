// Trazos de las placas (lienzo 360×84) y marcos (140×140, foto de radio 46).
// Cada pieza es una lista de capas: { move, shapes, box? }. `move` es cómo se
// mueve la capa (ver Layer en LookLayers.js); las figuras usan los colores de
// la pintura por letra: d fondo, x sombra, m color, l luz.
export const PLATE_W = 360;
export const PLATE_H = 84;
export const FRAME_BOX = 140;
export const FRAME_PHOTO = 92;

const H = PLATE_H;
const f = (n) => +n.toFixed(1);
// Azar con semilla: el dibujo sale siempre igual.
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
const fill = (d, color, opacity = 1) => ({ d, fill: color, opacity });
const line = (d, color, width, opacity = 1) => ({ d, stroke: color, width, opacity });
const dot = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const plus = (x, y, k) => `M${f(x - k)} ${f(y - k * 3)}h${f(2 * k)}v${f(2 * k)}h${f(2 * k)}v${f(2 * k)}h${f(-2 * k)}v${f(2 * k)}h${f(-2 * k)}v${f(-2 * k)}h${f(-2 * k)}v${f(-2 * k)}h${f(2 * k)}Z`;

// Las llamas bajan 14 por debajo del borde: al estirarse nunca enseñan la base.
function flames(rnd, count, width, low, high) {
  const base = H + 14;
  return Array.from({ length: count }, (_, i) => {
    const x = 60 + i * (320 / count);
    const w = width * (0.8 + rnd() * 0.5);
    const h = low + (high - low) * (i / count) * (0.65 + rnd() * 0.5) + 14;
    return `M${f(x)} ${base}C${f(x - w * 0.15)} ${f(base - h * 0.45)} ${f(x + w * 0.5)} ${f(base - h * 0.55)} ${f(x + w * 0.32)} ${f(base - h)}C${f(x + w * 0.85)} ${f(base - h * 0.72)} ${f(x + w * 1.15)} ${f(base - h * 0.35)} ${f(x + w)} ${base}Z`;
  }).join('');
}
// Ola que se repite cada 180: al correr un periodo entero no se nota el salto.
function wave(y, a) {
  const p = 180;
  let d = `M0 ${H + 4}L0 ${y}`;
  for (let x = 0; x < 720; x += p) d += `C${x + p * 0.25} ${y - a} ${x + p * 0.25} ${y - a} ${x + p * 0.5} ${y}C${x + p * 0.75} ${y + a} ${x + p * 0.75} ${y + a} ${x + p} ${y}`;
  return `${d}L720 ${H + 4}Z`;
}
function crowd(rnd, y) {
  let d = '';
  for (let x = 0; x < 370; x += 11) d += `M${x} ${H + 2}v${f(-(y - 3 + rnd() * 7))}a5 5 0 0 1 10 0V${H + 2}Z`;
  return d;
}
function rig(x) {
  let d = '';
  for (let r = 0; r < 2; r += 1) for (let c = 0; c < 4; c += 1) d += dot(x + c * 8 + 2.8, 8 + r * 8, 2.8);
  return d;
}
function stars(rnd, count) {
  return Array.from({ length: count }, () => dot(120 + rnd() * 240, rnd() * H, 0.6 + rnd() * 1.1)).join('');
}
function facets(rnd) {
  const points = [];
  for (let r = 0; r < 4; r += 1) for (let c = 0; c < 11; c += 1) points.push([c * 42 - 30 + (r % 2) * 20 + rnd() * 14, r * 34 - 8 + rnd() * 8]);
  const at = (r, c) => points[r * 11 + c].map(f).join(' ');
  const groups = ['', '', '', ''];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 10; c += 1) {
      groups[Math.floor(rnd() * 4)] += `M${at(r, c)}L${at(r, c + 1)}L${at(r + 1, c)}Z`;
      groups[Math.floor(rnd() * 4)] += `M${at(r, c + 1)}L${at(r + 1, c + 1)}L${at(r + 1, c)}Z`;
    }
  }
  return groups;
}
function bands(odd) {
  let d = '';
  for (let i = odd; i < 14; i += 2) d += `M${i * 40 - 60} 90L${i * 40 - 6} -6h40L${i * 40 - 20} 90Z`;
  return d;
}
function plusGrid() {
  let d = '';
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 9; c += 1) d += plus(150 + c * 26 + (r % 2) * 13, 14 + r * 28, 1.5);
  return d;
}

// --- Piezas del mes ---
const polarAt = (x, y, r, a) => `${f(x + r * Math.cos(a))} ${f(y + r * Math.sin(a))}`;
// Copo de seis brazos iguales: girar 60° lo deja idéntico (movimiento 'tick').
function flake(x, y, r) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const twigs = (at, size) => [0.55, -0.55].map((o) => `M${polarAt(x, y, at, a)}L${f(x + at * Math.cos(a) + size * Math.cos(a + o))} ${f(y + at * Math.sin(a) + size * Math.sin(a + o))}`).join('');
    return `M${x} ${y}L${polarAt(x, y, r, a)}${twigs(r * 0.45, r * 0.34)}${twigs(r * 0.7, r * 0.28)}`;
  }).join('');
}
function icicles(rnd, count, low, high) {
  return Array.from({ length: count }, (_, i) => {
    const x = 104 + i * (264 / count);
    const w = 13 + rnd() * 13;
    return `M${f(x)} -4L${f(x + w * 0.5)} ${f(low + (high - low) * (i / count) * (0.35 + rnd() * 0.85))}L${f(x + w)} -4Z`;
  }).join('');
}
const snow = (rnd, count) => Array.from({ length: count }, () => dot(130 + rnd() * 225, rnd() * H, 0.9 + rnd() * 1.5)).join('');
// Rachas y hojas: el mismo dibujo cada 180, como las olas.
function gust(y, length, bend, start) {
  return Array.from({ length: 4 }, (_, k) => {
    const x = k * 180 + start;
    return `M${x} ${y}C${f(x + length * 0.3)} ${y - bend} ${f(x + length * 0.6)} ${y + bend} ${x + length} ${y - 2}c14 -4 14 -18 2 -18c-9 0 -9 11 -1 11`;
  }).join('');
}
const leaves = (list) => [0, 1, 2, 3].flatMap((k) => list.map(([x, y, r]) => `M${x + k * 180} ${y}q${r} ${f(-r * 1.2)} ${f(r * 2.4)} ${f(-r * 0.5)}q${f(-r * 0.7)} ${f(r * 1.5)} ${f(-r * 2.4)} ${f(r * 0.5)}Z`)).join('');
const spark = (x, y, r) => Array.from({ length: 14 }, (_, i) => `M${polarAt(x, y, r * 0.32, (i * Math.PI) / 7)}L${polarAt(x, y, r * 0.82, (i * Math.PI) / 7)}`).join('');
const sparkEnds = (x, y, r) => Array.from({ length: 14 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 7; return dot(x + r * Math.cos(a), y + r * Math.sin(a), 1.7); }).join('');
const firework = (x, y, r, color, phase) => ({ move: 'pop', phase, pivot: [x, y], shapes: [line(spark(x, y, r), color, 2.4), fill(sparkEnds(x, y, r), color)] });
// Sol a franjas, más finas hacia abajo.
function slats(cx, cy, r) {
  let d = '';
  for (let i = 0; i < 7; i += 1) {
    const y = cy - r + (i * 2 * r) / 7 + 3 + i * 0.5;
    const h = (2 * r) / 7 - 1.2 - i * 0.75;
    const a = Math.sqrt(Math.max(0, r * r - (y - cy) ** 2));
    const b = Math.sqrt(Math.max(0, r * r - (y + h - cy) ** 2));
    d += `M${f(cx - a)} ${f(y)}A${r} ${r} 0 0 0 ${f(cx - b)} ${f(y + h)}H${f(cx + b)}A${r} ${r} 0 0 0 ${f(cx + a)} ${f(y)}Z`;
  }
  return d;
}

// Guirnalda de pino que cuelga en ondas de 92, con sus bombillas.
const swag = (x) => 5 + 13 * Math.sin((Math.PI * ((x - 90) % 92)) / 92);
function pine(rnd, step, length) {
  let d = '';
  for (let x = 90; x < 366; x += step) for (const side of [-1, 1]) d += `M${f(x)} ${f(swag(x))}l${f(side * (3 + rnd() * 4))} ${f(length * (0.6 + rnd() * 0.6))}`;
  return d;
}
const bulbs = (odd) => Array.from({ length: 7 }, (_, i) => {
  const x = 97 + (i * 2 + odd) * 19;
  const y = swag(x) + 12;
  return `M${f(x)} ${f(y - 4)}c5 1 5 9 0 12c-5 -3 -5 -11 0 -12Z`;
}).join('');

const BUILD_PLATE = {
  guirnalda: () => {
    const rnd = seeded(12);
    return [
      { move: 'glow', shapes: [fill(stars(rnd, 26), 'l', 0.8)] },
      { move: 'swayB', pivot: [204, 0], shapes: [line('M204 0V38', 'l', 1.2), fill(dot(204, 49, 11), 'x'), line('M193.6 46H214.4M193.6 52H214.4', 'm', 2.2), fill('M201 35h6v4h-6Z', 'l')] },
      { move: 'swayB', pivot: [318, 0], shapes: [line('M318 0V44', 'l', 1.2), fill(dot(318, 56, 12), 'm'), line('M306.7 52L329.3 60M309 47L327 65', 'l', 1.6, 0.8), fill('M315 41h6v4h-6Z', 'l')] },
      // La bola grande es un balón colgado.
      { move: 'sway', pivot: [260, 0], shapes: [
        line('M260 0V30', 'l', 1.4), fill('M256 26h8v5h-8Z', 'm'), fill(dot(260, 52, 22), 'l'),
        fill('M260 43l8.6 6.2l-3.3 10h-10.6l-3.3-10Z', 'd'), line('M260 43V31M268.6 49.2L280 45M265.3 59.2L273 70M254.7 59.2L247 70M251.4 49.2L240 45', 'd', 1.8),
      ] },
      { shapes: [line(pine(rnd, 3, 9), 'x', 2.4), line(pine(rnd, 4, 6), 'm', 1.6)] },
      { move: 'glow', shapes: [fill(bulbs(0), 'l')] },
      { move: 'glowB', shapes: [fill(bulbs(1), 'l')] },
    ];
  },
  escarcha: () => {
    const rnd = seeded(31);
    return [
      { shapes: [fill(icicles(rnd, 15, 16, 86), 'x'), fill(icicles(rnd, 13, 10, 58), 'm', 0.85)] },
      { move: 'glow', shapes: [fill(icicles(rnd, 15, 4, 24), 'l')] },
      { move: 'tick', pivot: [258, 45], shapes: [line(flake(258, 45, 30), 'l', 2.8)] },
      { shapes: [fill('M100 88C150 70 190 78 236 72S320 62 364 66V88Z', 'm'), fill('M130 88C180 78 230 84 270 78S340 72 364 74V88Z', 'l')] },
      { move: 'fall', shapes: [fill(snow(rnd, 20), 'l')] },
      { move: 'fallB', shapes: [fill(snow(rnd, 18), 'l')] },
    ];
  },
  vendaval: () => [
    { move: 'drift', width: 720, shapes: [fill(wave(66, 8), 'x'), line(gust(76, 80, 7, 0), 'm', 2)] },
    { move: 'driftFast', width: 720, shapes: [line(gust(30, 96, 12, 20), 'm', 3.2), fill(leaves([[12, 58, 8], [70, 20, 6], [120, 74, 7]]), 'm')] },
    { move: 'driftFast', width: 720, shapes: [line(gust(56, 120, 10, 70), 'l', 2.2, 0.9)] },
    { move: 'drift', width: 720, shapes: [fill(leaves([[30, 34, 7], [88, 62, 6], [142, 22, 8]]), 'l')] },
  ],
  aniversario: () => {
    const rnd = seeded(17);
    return [
      firework(262, 36, 34, 'l', 0), firework(196, 32, 24, 'm', 0.35), firework(334, 34, 22, 'm', 0.6), firework(226, 56, 16, 'l', 0.8),
      { shapes: [fill(crowd(rnd, 20), 'x'), fill(crowd(rnd, 11), 'd')] },
    ];
  },
  atardecer: () => [
    { shapes: [fill('M96 84C150 62 200 70 250 60S330 52 364 58V88H96Z', 'x')] },
    { move: 'sun', shapes: [fill(slats(250, 44, 38), 'l')] },
    { shapes: [
      line('M222 88V50H302V88M222 60H302M222 72H302M236 50V88M250 50V88M264 50V88M278 50V88M290 50V88', 'd', 1.1, 0.55),
      line('M220 88V48H304V88', 'd', 4), fill('M96 82C170 74 260 84 364 76V88H96Z', 'd'),
    ] },
  ],
  fuego: () => {
    const rnd = seeded(7);
    return [
      { move: 'flameSlow', shapes: [fill(flames(rnd, 9, 62, 24, 96), 'x')] },
      { move: 'flame', shapes: [fill(flames(rnd, 9, 48, 18, 76), 'm')] },
      { move: 'flameFast', shapes: [fill(flames(rnd, 10, 30, 8, 46), 'l')] },
      { move: 'ember', shapes: [fill(dot(302, 34, 2) + dot(234, 48, 1.6) + dot(348, 24, 1.7) + dot(269, 30, 1.4), 'l')] },
    ];
  },
  tormenta: () => [
    { shapes: [
      fill('M120 0H360V26C340 40 322 22 300 32C276 44 262 22 236 30C214 38 200 20 176 26C156 30 140 18 120 0Z', 'x'),
      fill('M170 0H360V14C336 26 322 10 296 18C270 26 250 8 226 14C206 18 190 10 170 0Z', 'm', 0.45),
      line('M130 90l10-26M200 90l8-22M312 90l9-24M346 90l8-22M158 70l7-18M284 84l6-16', 'm', 1.4, 0.6),
    ] },
    { move: 'flashB', shapes: [fill('M206 -4L184 30L198 32L170 88L178 46L164 44L186 -4Z', 'm')] },
    { move: 'flash', shapes: [fill('M318 -4L268 34L292 37L244 88L258 50L236 47L270 -4Z', 'l'), line('M244 56L222 64L214 80M286 30L320 48L330 72', 'l', 1.6)] },
  ],
  focos: () => {
    const rnd = seeded(11);
    return [
      { move: 'sway', pivot: [150, -6], shapes: [fill('M150 -6L70 100H210Z', 'm', 0.42)] },
      { move: 'swayB', pivot: [250, -6], shapes: [fill('M250 -6L180 100H320Z', 'l', 0.34)] },
      { move: 'sway', pivot: [335, -6], shapes: [fill('M335 -6L286 100H420Z', 'm', 0.42)] },
      { shapes: [fill(rig(134) + rig(234) + rig(318), 'l'), fill(crowd(rnd, 20), 'x'), fill(crowd(rnd, 11), 'd')] },
    ];
  },
  tifo: () => [
    { shapes: [fill(bands(1), 'x'), fill(bands(0), 'm', 0.55)] },
    { move: 'flag', shapes: [
      fill('M140 100V40C180 24 220 56 262 38C300 22 330 46 384 32V100Z', 'm'),
      fill('M140 66V54C180 38 220 70 262 52C300 36 330 60 384 46V58C330 72 300 48 262 64C220 82 180 50 140 66Z', 'l'),
    ] },
    { shapes: [fill(crowd(seeded(5), 14), 'd')] },
  ],
  olas: () => [
    { move: 'drift', width: 720, shapes: [fill(wave(26, 20), 'x')] },
    { move: 'driftBack', width: 720, shapes: [fill(wave(44, 17), 'm')] },
    { move: 'driftFast', width: 720, shapes: [fill(wave(62, 13), 'l')] },
  ],
  cristal: () => {
    const [a, b, c, e] = facets(seeded(9));
    return [
      { shapes: [fill(a, 'x'), fill(c, 'm', 0.5)] },
      { move: 'glow', shapes: [fill(b, 'm')] },
      { move: 'glowB', shapes: [fill(e, 'l', 0.9)] },
    ];
  },
  orbita: () => [
    { move: 'glow', shapes: [fill(stars(seeded(21), 46), 'l')] },
    { shapes: [line('M176 66C216 84 330 58 356 18', 'm', 1.5, 0.7), line('M196 78C250 92 350 60 372 30', 'm', 1, 0.4), fill(dot(268, 40, 27), 'm')] },
    { move: 'spin', pivot: [268, 40], shapes: [
      fill('M268 29l10.5 7.6l-4 12.3h-13l-4-12.3Z', 'd'),
      line('M268 29V13M278.5 36.6L294 31M274.5 48.9L284 62M261.5 48.9L252 62M257.5 36.6L242 31', 'd', 2.2),
      fill('M260 13.5h16l-8 5ZM294 30l1 14l-5-6ZM285 61l-13 6l5-7ZM251 61l13 6l-5-7ZM242 30l-1 14l5-6Z', 'd'),
    ] },
    { shapes: [fill('M268 13A27 27 0 0 1 268 67A36 36 0 0 0 268 13Z', 'd', 0.42), line('M233 57C250 66 298 50 308 28', 'l', 3.5), fill(dot(328, 14, 4.5), 'l')] },
  ],
  amatista: () => [
    { shapes: [
      fill('M180 90L236 -6h34L214 90ZM290 90L346 -6h16L306 90Z', 'm', 0.18),
      line('M110 22C170 4 210 58 268 36S340 10 372 30', 'l', 1.6, 0.75), line('M140 74C190 40 230 92 282 62S350 70 372 56', 'l', 1.1, 0.55), line('M200 -4C188 28 220 44 206 90', 'm', 1.3),
    ] },
    { move: 'glow', shapes: [fill(plusGrid(), 'm', 0.6)] },
    { move: 'tick', pivot: [262, 42], shapes: [{ ...line(dot(262, 42, 33), 'l', 3), dash: '1.5 5.41' }] },
    { shapes: [fill('M252 18h20l14 14v20l-14 14h-20l-14-14v-20Z', 'd'), line('M252 18h20l14 14v20l-14 14h-20l-14-14v-20Z', 'l', 3), fill(plus(262, 42, 4), 'l')] },
  ],
};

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
const dashes = (r, width, color, count, share) => {
  const step = (T * r) / count;
  return { ...ring(r, width, color), dash: `${(step * share).toFixed(3)} ${(step * (1 - share)).toFixed(3)}` };
};

// `turn`: grados por vuelta del reloj. Siempre un múltiplo del dibujo que se
// repite, para que el bucle no pegue un salto.
function streamer(r, a0, a1) {
  return `M${Array.from({ length: 41 }, (_, i) => polar(r + 5.5 * Math.sin((i / 40) * 3 * T), a0 + ((a1 - a0) * i) / 40)).join('L')}`;
}
const chips = (r, start) => Array.from({ length: 11 }, (_, i) => {
  const a = start + (i * T) / 11;
  return `M${polar(r - 2.6, a - 0.045)}L${polar(r + 2.6, a - 0.02)}L${polar(r + 2.2, a + 0.075)}L${polar(r - 3, a + 0.05)}Z`;
}).join('');
const star = (x, y, r, turn = 0) => `M${Array.from({ length: 10 }, (_, i) => polarAt(x, y, i % 2 ? r * 0.42 : r, turn - Math.PI / 2 + (i * Math.PI) / 5)).join('L')}Z`;

const BUILD_FRAME = {
  serpentina: () => [
    { move: 'turn', turn: -720 / 11, shapes: [fill(chips(66, 0), 'l'), fill(chips(61, 0.29), 'm')] },
    { move: 'turn', turn: 360, shapes: [line(streamer(57, 0, 1.8), 'm', 6), line(streamer(57, 2.1, 3.9), 'l', 6), line(streamer(57, 4.2, 6), 'x', 6)] },
    { shapes: [ring(48.5, 3.5, 'l')] },
  ],
  campeon: () => [
    { shapes: [fill('M46 112L32 134l11 -2l6 7l12 -24ZM94 112l14 22l-11 -2l-6 7l-12 -24Z', 'm'), ring(56, 15, 'x'), ring(63.5, 2.2, 'l')] },
    { move: 'turn', turn: -120, shapes: [fill(Array.from({ length: 12 }, (_, i) => { const a = (i * T) / 12; return star(C + 56 * Math.cos(a), C + 56 * Math.sin(a), i % 4 ? 3.6 : 6, a + Math.PI / 2); }).join(''), 'l')] },
    { shapes: [ring(48.5, 3.5, 'l'), fill('M52 118h36l-5 8l5 8h-36l5 -8Z', 'd'), line('M52 118h36l-5 8l5 8h-36l5 -8Z', 'l', 2), fill(star(70, 126, 5), 'l')] },
  ],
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
  estadio: () => [
    { shapes: [ring(56, 16, 'd'), ring(63.5, 1.5, 'm'), ring(48, 3, 'm')] },
    { move: 'turn', turn: 60, shapes: [dashes(56, 7, 'l', 18, 0.42)] },
    { move: 'glow', shapes: [dashes(56, 7, 'm', 9, 0.21)] },
  ],
  orbita: () => [
    { shapes: [ring(49, 3, 'm'), ring(61, 1.2, 'm')] },
    { move: 'turn', turn: 360, shapes: [line(arc(61, -1.7, -0.1), 'l', 4), fill(dot(131, 70, 7.5), 'l'), fill(dot(131, 70, 3), 'd')] },
    { move: 'turn', turn: -360, shapes: [line(arc(55, 1.2, 2.4), 'm', 3)] },
  ],
  laurel: () => [
    { shapes: [fill(laurel(), 'm'), ring(48, 4, 'l')] },
    { move: 'glow', shapes: [fill('M70 118l4 8l9 1l-6.5 6l1.5 7l-8-3.5l-8 3.5l1.5-7l-6.5-6l9-1Z', 'l')] },
  ],
  turbina: () => [
    { move: 'turn', turn: 360, shapes: [
      fill(petals(10, 46, 69, 1.05), 'x'), fill(petals(10, 46, 63, 0.75), 'm'),
      line(Array.from({ length: 10 }, (_, i) => `M${polar(50, (i * T) / 10 + 0.1)}L${polar(61, (i * T) / 10 + 0.45)}`).join(''), 'l', 1.6),
    ] },
    { shapes: [ring(49, 6, 'd'), ring(47, 2.5, 'l'), ring(53, 1.5, 'l')] },
  ],
};

const cache = new Map();
const build = (table, kind, key) => {
  if (!table[key]) return [];
  const id = `${kind}:${key}`;
  if (!cache.has(id)) cache.set(id, table[key]());
  return cache.get(id);
};
export const plateLayers = (key) => build(BUILD_PLATE, 'plate', key);
export const frameLayers = (key) => build(BUILD_FRAME, 'frame', key);
