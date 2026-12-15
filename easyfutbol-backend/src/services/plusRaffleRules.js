// Bases del sorteo mensual Plus (sin base de datos, para poder probarlas).
// - Cada día 25 a las 16:00 hora de Madrid.
// - 5 ganadores distintos, 1 EasyPass cada uno, elegidos totalmente al azar.
// - Entran los Plus activos en ese momento que ya eran Plus al menos 5 días antes.
import { randomInt } from 'node:crypto';
import { madridWallTimeToUtc, partsInMadrid } from '../utils/madridDateTime.js';

export const RAFFLE_DAY = 25;
export const RAFFLE_TIME = '16:00:00';
export const RAFFLE_WINNERS = 5;
export const RAFFLE_EASYPASS = 1;
export const RAFFLE_MIN_DAYS = 5;

/** Mes del sorteo ('2026-12') y su hora exacta (UTC) para la fecha dada. */
export function raffleForDate(now = new Date()) {
  const p = partsInMadrid(now);
  const month = `${p.year}-${p.month}`;
  const drawAt = madridWallTimeToUtc(`${month}-${RAFFLE_DAY}`, RAFFLE_TIME);
  return { month, drawAt, cutoff: new Date(drawAt.getTime() - RAFFLE_MIN_DAYS * 24 * 3600 * 1000) };
}

/** ¿Toca sortear ya este mes? (a partir del 25 a las 16:00; si el servidor estaba caído, en cuanto vuelva ese mes). */
export const isRaffleDue = (now = new Date()) => now.getTime() >= raffleForDate(now).drawAt.getTime();

/** Elige `count` distintos al azar (Fisher-Yates con crypto). */
export function pickWinners(ids, count = RAFFLE_WINNERS, rand = randomInt) {
  const pool = [...new Set(ids.map(Number).filter((id) => id > 0))];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = rand(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}
