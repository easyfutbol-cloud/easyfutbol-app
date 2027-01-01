// ¿Compensa Plus solo por dinero? Cuentas de un mes, en céntimos. Los precios, el
// descuento, la cuota y los EasyPass incluidos llegan siempre del servidor.

/** Más de un partido al día no es un ritmo real: si no compensa ni así, se dice que no compensa. */
export const MAX_MONTHLY_MATCHES = 31;
/** Sin historial: un partido a la semana. */
export const DEFAULT_MATCHES = 4;

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 90;

const positiveInt = (value) => (Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : null);

/**
 * Packs con su precio de siempre, de menor a mayor. Se usa original_price_cents y no
 * price_cents para dejar fuera el -50 % del primer EasyPass, las promociones y los
 * descuentos personales: son de una vez y no se repiten cada mes.
 */
export function listPacks(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => ({ credits: positiveInt(row.easyPassAmount ?? row.credits), priceCents: positiveInt(row.original_price_cents ?? row.price_cents) }))
    .filter((pack) => pack.credits && pack.priceCents)
    .sort((a, b) => a.credits - b.credits);
}

/** El pack con el partido más barato. */
export function cheapestPack(packs) {
  return packs.reduce((best, pack) => (!best || pack.priceCents / pack.credits < best.priceCents / best.credits ? pack : best), null);
}

/** Cuota y ventajas del plan, o null si falta algo: sin datos reales no hay cuenta. */
export function planTerms(plan) {
  const feeCents = positiveInt(plan?.price_cents);
  const included = Number(plan?.benefits?.monthly_easypass);
  const discountPercent = Number(plan?.benefits?.easypass_discount_percent);
  if (!feeCents || !Number.isInteger(included) || included < 0 || !(discountPercent >= 0 && discountPercent < 100)) return null;
  return { feeCents, included, discountPercent };
}

/**
 * Los EasyPass no caducan, así que cada partido cuesta su parte del pack elegido
 * aunque el pack dure más de un mes.
 */
export function monthlySavings({ matches, pack, terms }) {
  // Mismo redondeo que el servidor (getPackPricing).
  const plusPackCents = Math.round(pack.priceCents * (1 - terms.discountPercent / 100));
  const included = Math.min(matches, terms.included);
  const paid = matches - included;
  const normalCents = Math.round((matches * pack.priceCents) / pack.credits);
  const plusCents = Math.round((paid * plusPackCents) / pack.credits);
  const savedCents = normalCents - plusCents;
  return {
    included, paid, normalCents, plusCents, savedCents,
    unitCents: pack.priceCents / pack.credits,
    plusUnitCents: plusPackCents / pack.credits,
    feeCents: terms.feeCents,
    netCents: savedCents - terms.feeCents,
  };
}

/** Desde cuántos partidos al mes el ahorro cubre la cuota, o null si no llega nunca. */
export function breakEvenMatches({ pack, terms }) {
  for (let matches = 1; matches <= MAX_MONTHLY_MATCHES; matches += 1) {
    if (monthlySavings({ matches, pack, terms }).netCents >= 0) return matches;
  }
  return null;
}

/**
 * Partidos al mes del jugador en los últimos 90 días (o desde su primer partido, si
 * empezó hace menos). Varias entradas del mismo partido cuentan una vez y las que ha
 * asignado a otra persona no cuentan. null si no ha jugado en ese tiempo.
 */
export function averageMonthlyMatches(inscriptions, userId, now = new Date()) {
  const played = new Map();
  for (const row of Array.isArray(inscriptions) ? inscriptions : []) {
    const at = new Date(row.starts_at).getTime();
    const mine = row.reserved_by_other || !row.assigned_user_id || Number(row.assigned_user_id) === Number(userId);
    if (row.status === 'confirmed' && mine && at <= now.getTime()) played.set(Number(row.match_id), at);
  }
  const since = now.getTime() - WINDOW_DAYS * DAY;
  const dates = [...played.values()];
  const recent = dates.filter((at) => at >= since).length;
  if (!recent) return null;
  const days = Math.min(WINDOW_DAYS, Math.max(30, (now.getTime() - Math.min(...dates)) / DAY));
  return Math.min(MAX_MONTHLY_MATCHES, Math.max(1, Math.round((recent * 30) / days)));
}
