// Pieza del mes del Vestuario Plus: una placa o un marco que solo se gana en su
// mes, siendo Plus y jugando dos partidos. Reglas puras, sin base de datos.
// Quien no la gana puede hacerlo cuando ese mes vuelve, al año siguiente.
import { monthKey, periodEndsOn, shiftMonth } from './engagementRules.js';

export const MATCHES_NEEDED = 2;
export const FIRST_MONTH = '2026-12';
// paint: la pintura con la que se presenta y se pone.
export const MONTHLY_PIECES = [
  { code: 'guirnalda', month: 12, kind: 'plate', paint: 'carmesi' },
  { code: 'escarcha', month: 1, kind: 'plate', paint: 'hielo' },
  { code: 'serpentina', month: 2, kind: 'frame', paint: 'rosa' },
  { code: 'vendaval', month: 3, kind: 'plate', paint: 'verde' },
  { code: 'aniversario', month: 4, kind: 'plate', paint: 'naranja' },
  { code: 'campeon', month: 5, kind: 'frame', paint: 'carmesi' },
  { code: 'atardecer', month: 6, kind: 'plate', paint: 'rosa' },
];

export const isMonthly = (code) => MONTHLY_PIECES.some((piece) => piece.code === code);

/** La pieza en juego en un mes 'AAAA-MM', o null si ese mes no hay. */
export function pieceOfMonth(key) {
  if (!key || key < FIRST_MONTH) return null;
  return MONTHLY_PIECES.find((piece) => piece.month === Number(key.slice(5))) || null;
}

/** Partidos con el acta publicada en un mes (hora de Madrid). */
export const playedInMonth = (matches, key) => matches.filter((match) => monthKey(match.starts_at) === key).length;

/** Primer mes, a partir de `key` incluido, en que se juega una pieza. */
function nextMonthOf(piece, key) {
  const from = key < FIRST_MONTH ? FIRST_MONTH : key;
  const year = Number(from.slice(0, 4));
  return `${piece.month >= Number(from.slice(5)) ? year : year + 1}-${String(piece.month).padStart(2, '0')}`;
}

/** Lo que pinta la pantalla. owned: códigos ganados; played: partidos de este mes. */
export function monthlyView({ now, owned = [], played = 0 }) {
  const key = monthKey(now);
  const has = new Set(owned);
  const piece = pieceOfMonth(key);
  const collection = MONTHLY_PIECES.map((item) => {
    const month = nextMonthOf(item, key);
    // Ya ha salido alguna vez si su próxima cita no es la primera.
    const seen = month > nextMonthOf(item, FIRST_MONTH);
    const state = has.has(item.code) ? 'won' : item === piece ? 'current' : seen ? 'missed' : 'upcoming';
    return { code: item.code, kind: item.kind, paint: item.paint, month_number: item.month, month, state };
  });
  const next = collection.filter((item) => item.code !== piece?.code && item.state !== 'won').sort((a, b) => a.month.localeCompare(b.month))[0];
  return {
    current: piece && {
      code: piece.code, kind: piece.kind, paint: piece.paint, month_number: piece.month, month: key,
      played: Math.min(played, MATCHES_NEEDED), target: MATCHES_NEEDED, owned: has.has(piece.code), ends_on: periodEndsOn('month', key),
    },
    next: next || null,
    collection,
  };
}

/** Meses que se miran al abrir la app: este y el anterior, por las actas publicadas tarde. */
export const monthsToCheck = (now) => { const key = monthKey(now); return [key, shiftMonth(key, -1)]; };

/** Mes 'AAAA-MM' → primer instante del siguiente, para saber si ya era Plus. */
export const monthEnd = (key) => `${shiftMonth(key, 1)}-01 00:00:00`;
