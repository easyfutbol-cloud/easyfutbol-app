// Reglas puras para los informes de error de la app y del servidor.
import crypto from 'crypto';

const clip = (value, max) => {
  const text = String(value ?? '').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

const ALLOWED_PLATFORMS = new Set(['ios', 'android', 'web', 'server']);

/**
 * Limpia lo que manda el cliente: recorta tamaños y descarta lo que no es texto.
 * Devuelve null si no hay nada útil que guardar.
 */
export function normalizeErrorReport(body = {}, { source = 'app' } = {}) {
  const message = clip(body.message, 500);
  if (!message) return null;
  const platform = String(body.platform || '').toLowerCase();
  return {
    source: source === 'server' ? 'server' : 'app',
    name: clip(body.name || 'Error', 120),
    message,
    stack: body.stack ? clip(body.stack, 8000) : null,
    screen: body.screen ? clip(body.screen, 80) : null,
    platform: ALLOWED_PLATFORMS.has(platform) ? platform : null,
    app_version: body.appVersion ? clip(body.appVersion, 30) : null,
    update_id: body.updateId ? clip(body.updateId, 64) : null,
    is_fatal: body.isFatal ? 1 : 0,
  };
}

/** Quita lo que cambia entre ocurrencias del mismo fallo (ids, números, rutas con hash). */
export function normalizeMessageForGrouping(message) {
  return String(message || '')
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
    .replace(/\d+/g, '<n>')
    .trim();
}

/** Primera línea del stack que apunta a una función, sin números de línea/columna. */
export function topStackFrame(stack) {
  const lines = String(stack || '').split('\n').map((line) => line.trim()).filter(Boolean);
  const frame = lines.find((line) => /^at\s|@/.test(line)) || '';
  return frame.replace(/:\d+(:\d+)?\)?$/, '').replace(/\?[^\s)]*/g, '');
}

export function errorFingerprint(report) {
  const key = [report.source, report.name, normalizeMessageForGrouping(report.message), topStackFrame(report.stack)].join('|');
  return crypto.createHash('sha1').update(key).digest('hex');
}
