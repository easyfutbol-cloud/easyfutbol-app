// Reglas puras del gol y la parada de la semana (sin base de datos).
import { partsInMadrid } from '../utils/madridDateTime.js';

export const AWARD_CATEGORIES = {
  goal: { emoji: '⚽', title: 'Gol de la semana', best: 'el mejor gol' },
  save: { emoji: '🧤', title: 'Parada de la semana', best: 'la mejor parada' },
};

// Primera semana (lunes) que se premia con 1 EasyPass y aviso. Las anteriores
// (desde abril) se apuntan solo para que salgan en el perfil.
export const AWARD_REWARD_FROM_WEEK = process.env.WEEKLY_AWARD_REWARD_FROM || '2026-11-30';
export const AWARD_FIRST_WEEK = '2026-03-30'; // lunes de la semana del 1 de abril
export const AWARD_EASYPASS = 1;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function utcDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
const toIso = (date) => date.toISOString().slice(0, 10);

export function addDays(iso, days) {
  const date = utcDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

/** Lunes de la semana de una fecha AAAA-MM-DD. */
export function mondayOf(iso) {
  const date = utcDate(iso);
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return toIso(date);
}

/** Lunes de la semana actual en Madrid. */
export function currentWeekStart(now = new Date()) {
  const p = partsInMadrid(now);
  return mondayOf(`${p.year}-${p.month}-${p.day}`);
}

/** AAAA-MM-DD válido y lunes, o null. */
export function normalizeWeekStart(value) {
  const text = String(value ?? '').trim().slice(0, 10);
  if (!ISO_DATE.test(text)) return null;
  const date = utcDate(text);
  if (Number.isNaN(date.getTime()) || toIso(date) !== text) return null;
  return mondayOf(text) === text ? text : null;
}

/** Solo enlaces http(s); vacío = sin vídeo. false = no válido. */
export function normalizeVideoUrl(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (text.length > 500 || !/^https?:\/\/[^\s]+$/i.test(text)) return false;
  return text;
}

export function canReward(weekStart) {
  return weekStart >= AWARD_REWARD_FROM_WEEK;
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** "13–19 abr" / "28 abr – 4 may" */
export function weekLabel(weekStart) {
  const start = utcDate(weekStart);
  const end = utcDate(addDays(weekStart, 6));
  const sm = MONTHS[start.getUTCMonth()];
  const em = MONTHS[end.getUTCMonth()];
  return sm === em
    ? `${start.getUTCDate()}–${end.getUTCDate()} ${em}`
    : `${start.getUTCDate()} ${sm} – ${end.getUTCDate()} ${em}`;
}

/** Resumen para el perfil: cuántos de cada y la lista, más recientes primero. */
export function summarizeAwards(rows) {
  const items = rows
    .map((row) => ({
      id: Number(row.id),
      category: row.category,
      ...AWARD_CATEGORIES[row.category],
      week_start: row.week_start,
      week_label: weekLabel(row.week_start),
      location_name: row.location_name || null,
      video_url: row.video_url || null,
    }))
    .sort((a, b) => (a.week_start < b.week_start ? 1 : a.week_start > b.week_start ? -1 : a.category.localeCompare(b.category)));
  return {
    goals: items.filter((item) => item.category === 'goal').length,
    saves: items.filter((item) => item.category === 'save').length,
    items,
  };
}
