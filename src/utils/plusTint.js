// La carta y la portada Plus están dibujadas en amatista. Aquí se pasan a la
// pintura que lleva el socio: cambia el tono y la viveza de cada color y se
// conserva su luz, para que los textos se lean igual de bien en todas.
import { PAINTS } from './plusLook';
import { CARD_BY_KEY, PLUS_CARD_KEY } from './weeklyCards';

const BASE_PAINT = 'amatista';

function toHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min;
  const l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

function toHex(h, s, l) {
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function buildTint(paint) {
  if (paint === BASE_PAINT) return (hex) => hex;
  const [hue, vivid] = toHsl(PAINTS[paint].m);
  const boost = vivid / toHsl(PAINTS[BASE_PAINT].m)[1];
  return (hex) => {
    const [, s, l] = toHsl(hex);
    return s ? toHex(hue, Math.min(0.95, s * boost), l) : hex;
  };
}

const known = (paint) => (PAINTS[paint] ? paint : BASE_PAINT);

/** Algo que depende de la pintura (un color, un dibujo…), calculado una sola vez por pintura. */
export function perPaint(build) {
  const cache = new Map();
  return (paint) => {
    const key = known(paint);
    if (!cache.has(key)) cache.set(key, build(tintFor(key)));
    return cache.get(key);
  };
}

const tints = new Map();
/** Función que pasa un color de la carta amatista a esa pintura. */
export function tintFor(paint) {
  const key = known(paint);
  if (!tints.has(key)) tints.set(key, buildTint(key));
  return tints.get(key);
}

const themes = new Map();
/** Diseño de la carta Plus con la pintura del socio (`data`: su carta o los extras de su portada). El resto de cartas, igual. */
export function paintedTheme(theme, data) {
  const paint = known(data?.plus?.paint);
  if (theme?.key !== PLUS_CARD_KEY || paint === BASE_PAINT) return theme;
  if (!themes.has(paint)) {
    const tint = tintFor(paint);
    const plus = CARD_BY_KEY[PLUS_CARD_KEY];
    themes.set(paint, { ...plus, key: `${PLUS_CARD_KEY}-${paint}`, paint, base: plus.base.map(tint), rim: plus.rim.map(tint), accent: tint(plus.accent) });
  }
  return themes.get(paint);
}
