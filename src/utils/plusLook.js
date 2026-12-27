// Vestuario Plus: el color y el marco del socio, sin React, para probarlo.
// Los códigos son de los que valida el servidor (plusLookRules.js).
// Pintura: d fondo, x sombra, m color, l luz.
export const PAINTS = {
  naranja: { name: 'Naranja', d: '#1c0a03', x: '#8f2700', m: '#ff5a00', l: '#ffc07a' },
  carmesi: { name: 'Carmesí', d: '#1d0408', x: '#7c0b22', m: '#ee2440', l: '#ff9ea2' },
  rosa: { name: 'Rosa', d: '#1f0517', x: '#84134f', m: '#f5409f', l: '#ffb8dd' },
  amatista: { name: 'Amatista', d: '#160b25', x: '#472a78', m: '#8f63d6', l: '#ede6fa' },
  azul: { name: 'Eléctrico', d: '#040d28', x: '#12338c', m: '#2b6bff', l: '#a9d3ff' },
  hielo: { name: 'Hielo', d: '#041a24', x: '#0c5673', m: '#22b8dd', l: '#d5f7ff' },
  verde: { name: 'Césped', d: '#04190e', x: '#0c5c36', m: '#1fb866', l: '#b9f7c9' },
  titanio: { name: 'Titanio', d: '#101216', x: '#474e5a', m: '#9aa3b0', l: '#ffffff' },
};
// El servidor admite más marcos; los que no están aquí se ven como "sin marco".
export const FRAME_NAMES = { laurel: 'Laurel', llamas: 'Llamarada', rayos: 'Alto voltaje', orbita: 'Órbita' };

export const paintFor = (key) => PAINTS[key] || PAINTS.amatista;
export const hasPlusFrame = (look) => Boolean(look && FRAME_NAMES[look.frame]);

const light = (hex) => [1, 3, 5].reduce((sum, at, i) => {
  const c = parseInt(hex.slice(at, at + 2), 16) / 255;
  return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
}, 0);
/** Contraste entre dos colores, de 1 (iguales) a 21. */
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const MIN_CONTRAST = 2.4;
const cardPaints = new WeakMap(); // por carta: el dibujo del marco solo se rehace si cambia la pintura
/**
 * Pintura del marco dentro de una carta: sale de su borde, para que parezca
 * parte de ella. rim: luz, color, luz media y sombra; base: su fondo. Si el
 * color se pierde sobre el fondo, se usa el tono del borde que más se ve.
 */
export function cardPaint(card) {
  if (cardPaints.has(card)) return cardPaints.get(card);
  const { rim, base } = card;
  const [l, main, soft, x] = rim;
  const seen = (color) => contrast(color, base[0]);
  const m = seen(main) >= MIN_CONTRAST ? main : [main, soft, l].reduce((best, color) => (seen(color) > seen(best) ? color : best));
  const paint = { d: base[base.length - 1], x, m, l: m === l ? soft : l };
  cardPaints.set(card, paint);
  return paint;
}

/** Las del Hall of Fame y sus clubes no se firman: ahí la firma es parte del premio. */
export const canSign = (cardKey) => !/hall-of-fame|-club-/.test(cardKey || '');

/** La carta y la portada Plus van firmadas mientras el socio no apague la firma. */
export const plusSigned = (data) => !Number(data?.plus?.unsigned);

/** Marco liso con los colores del Plus, para imágenes compartidas; si no, el canjeado. */
export function flatFrame(look, frame) {
  if (!hasPlusFrame(look)) return frame || null;
  const paint = paintFor(look.paint);
  return { colors: [paint.l, paint.m, paint.x] };
}
