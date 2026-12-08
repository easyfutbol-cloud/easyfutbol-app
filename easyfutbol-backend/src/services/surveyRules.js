// Reglas puras de las encuestas anónimas (sin base de datos), para poder probarlas.
import { partsInMadrid } from '../utils/madridDateTime.js';

// Encuestas conocidas. Las opciones deben coincidir con las de la app
// (src/components/SurveyHost.js).
export const SURVEYS = {
  comunidad_vll_2026: {
    key: 'comunidad_vll_2026',
    audienceLocation: 'valladolid',
    // Valor genérico que se guarda con cada respuesta; igual para todos.
    locationLabel: 'Valladolid',
    questions: [
      {
        id: 'aficion',
        label: '¿Eres aficionado del Real Valladolid?',
        options: [
          { id: 'socio', label: 'Sí, soy socio o abonado' },
          { id: 'aficionado', label: 'Sí, pero no soy socio' },
          { id: 'de_lejos', label: 'Lo sigo de lejos' },
          { id: 'no', label: 'No' },
        ],
      },
      {
        id: 'estadio',
        label: '¿Cuántas veces has ido al estadio Zorrilla esta temporada?',
        options: [
          { id: 'ninguna', label: 'Ninguna' },
          { id: '1_2', label: '1 o 2' },
          { id: '3_5', label: '3 a 5' },
          { id: '6_mas', label: '6 o más' },
        ],
      },
    ],
  },
};

export const DEFAULT_WINDOW_HOURS = 72;
const MAX_WINDOW_HOURS = 24 * 30;

export const getSurveyDefinition = (key) => (Object.prototype.hasOwnProperty.call(SURVEYS, key) ? SURVEYS[key] : null);

/** Activa, ya empezada y sin terminar. Fechas en null = sin límite por ese lado. */
export function isSurveyOpen(row, now = new Date()) {
  if (!row || !Number(row.is_active)) return false;
  const time = now.getTime();
  if (row.starts_at && new Date(row.starts_at).getTime() > time) return false;
  if (row.ends_at && new Date(row.ends_at).getTime() <= time) return false;
  return true;
}

/** Solo la sede elegida por el jugador (users.preferred_location). Sin sede → fuera. */
export function isInSurveyAudience(preferredLocation, audienceLocation) {
  const value = String(preferredLocation || '').trim().toLowerCase();
  const audience = String(audienceLocation || '').trim().toLowerCase();
  return Boolean(value) && Boolean(audience) && value === audience;
}

/** Devuelve { q1, q2 } si las dos respuestas son opciones válidas, si no null. */
export function parseSurveyAnswers(definition, body) {
  if (!definition) return null;
  const [first, second] = definition.questions;
  const q1 = String(body?.[first.id] ?? '');
  const q2 = String(body?.[second.id] ?? '');
  const valid = (question, value) => question.options.some((option) => option.id === value);
  if (!valid(first, q1) || !valid(second, q2)) return null;
  return { q1, q2 };
}

/** Ventana de activación: desde ahora y durante `hours` horas (72 por defecto). */
export function activationWindow(now = new Date(), hours = DEFAULT_WINDOW_HOURS) {
  const parsed = Number(hours);
  const safeHours = Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, MAX_WINDOW_HOURS) : DEFAULT_WINDOW_HOURS;
  // Segundos enteros: MySQL redondea los milisegundos de un DATETIME y podría
  // dejar el inicio un instante en el futuro.
  const start = Math.floor(now.getTime() / 1000) * 1000;
  return { startsAt: new Date(start), endsAt: new Date(start + safeHours * 60 * 60 * 1000) };
}

/** Día de hoy en Madrid (YYYY-MM-DD): lo único que se guarda de la fecha. */
export function madridDay(now = new Date()) {
  const parts = partsInMadrid(now);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const pct = (count, total) => (total ? Math.round((count / total) * 1000) / 10 : 0);

/**
 * Recuento por pregunta y opción y cruce de las dos preguntas a partir de
 * filas { q1_option, q2_option, responses }. Ignora opciones desconocidas.
 */
export function buildSurveyResults(definition, rows = []) {
  const [first, second] = definition.questions;
  const cells = first.options.map(() => second.options.map(() => 0));
  for (const row of rows) {
    const i = first.options.findIndex((option) => option.id === row.q1_option);
    const j = second.options.findIndex((option) => option.id === row.q2_option);
    if (i >= 0 && j >= 0) cells[i][j] += Number(row.responses) || 0;
  }
  const total = cells.flat().reduce((sum, value) => sum + value, 0);
  const rowTotals = cells.map((row) => row.reduce((sum, value) => sum + value, 0));
  const colTotals = second.options.map((_, j) => cells.reduce((sum, row) => sum + row[j], 0));

  const summarize = (question, totals) => ({
    id: question.id,
    label: question.label,
    options: question.options.map((option, index) => ({
      id: option.id, label: option.label, count: totals[index], pct: pct(totals[index], total),
    })),
  });

  return {
    total,
    questions: [summarize(first, rowTotals), summarize(second, colTotals)],
    cross: {
      rows: first.options.map(({ id, label }) => ({ id, label })),
      cols: second.options.map(({ id, label }) => ({ id, label })),
      cells,
    },
  };
}

const csvCell = (value) => {
  const text = String(value ?? '');
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** CSV con el cruce completo: una fila por combinación de respuestas. */
export function surveyResultsToCsv(definition, results) {
  const [first, second] = definition.questions;
  const lines = [[first.label, second.label, 'Respuestas'].map(csvCell).join(',')];
  results.cross.rows.forEach((row, i) => {
    results.cross.cols.forEach((col, j) => {
      lines.push([row.label, col.label, results.cross.cells[i][j]].map(csvCell).join(','));
    });
  });
  return `${lines.join('\n')}\n`;
}
