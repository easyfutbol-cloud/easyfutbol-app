// Adelanto de la carta legendaria de Fin de año 2026. Hasta el 20 de diciembre
// la carta sale tapada y cada dos días se destapa un trozo con su pista; del
// 20 al 26 se enseña el diseño; el 26 se reparte (backend: WELCOME_RELEASE_AT)
// y el adelanto desaparece. Todas las horas son de Madrid.
import { CARD_BY_KEY, WELCOME_KEY } from '../../utils/weeklyCards';

export const TEASER_REVEAL_AT = Date.parse('2026-12-19T23:00:00Z'); // 20 dic, 00:00
export const WELCOME_RELEASE_AT = Date.parse('2026-12-26T09:00:00Z'); // 26 dic, 10:00

// Cada pista destapa un trozo de la carta (coordenadas de la carta, 200x290):
// el reloj, los fuegos, las estrellas, el año y la cinta. Nunca el nombre ni la foto.
export const TEASER_CLUES = [
  { from: Date.parse('2026-12-10T23:00:00Z'), day: '11 dic', text: 'Un reloj a punto de dar las doce.', hole: { cx: 100, cy: 33, r: 22 } },
  { from: Date.parse('2026-12-12T23:00:00Z'), day: '13 dic', text: 'Algo estalla en el cielo.', hole: { cx: 166, cy: 132, r: 27 } },
  { from: Date.parse('2026-12-14T23:00:00Z'), day: '15 dic', text: 'Brilla más a medianoche.', hole: { cx: 40, cy: 146, r: 20 } },
  { from: Date.parse('2026-12-16T23:00:00Z'), day: '17 dic', text: 'Solo para quien ha jugado en 2026.', hole: { x: 70, y: 250, w: 60, h: 23 } },
  { from: Date.parse('2026-12-18T23:00:00Z'), day: '19 dic', text: 'Mañana se destapa entera.', hole: { x: 46, y: 226, w: 108, h: 20 } },
];

export const TEASER_THEME = CARD_BY_KEY[WELCOME_KEY];

// La carta del adelanto no es la de nadie todavía: la media y los atributos
// salen cuando se reparte, con los datos de cada uno.
export const TEASER_CARD = {
  overall: '??',
  tier: 'gold',
  position: null,
  matches_played: '?',
  attributes: ['GOL', 'ASI', 'PAR', 'VIC', 'MVP', 'EXP'].map((label) => ({ key: label, label, value: '??' })),
};

/** 'mystery' (silueta) | 'preview' (diseño) | null (ya repartida: no se enseña). */
export function teaserPhase(now = Date.now()) {
  if (now < TEASER_REVEAL_AT) return 'mystery';
  if (now < WELCOME_RELEASE_AT) return 'preview';
  return null;
}

export function unlockedClues(now = Date.now()) {
  return TEASER_CLUES.filter((clue) => now >= clue.from);
}

/** "8d 14h 22m" (y los segundos si se piden). */
export function countdownText(target, now = Date.now(), withSeconds = false) {
  const left = Math.max(0, Math.floor((target - now) / 1000));
  const d = Math.floor(left / 86400);
  const h = Math.floor((left % 86400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (d || h) parts.push(`${h}h`);
  parts.push(`${m}m`);
  if (withSeconds) parts.push(`${String(s).padStart(2, '0')}s`);
  return parts.join(' ');
}
