// Temporada del wrapped: el resumen de 2026 se enseñó del 1 al 31 de diciembre
// (hora de Madrid). Fuera de esas fechas no hay ningún acceso en la app; las
// pantallas siguen para que funcionen las notificaciones ya enviadas.
export const WRAPPED_YEAR = 2026;
const WINDOW_START = Date.parse('2026-11-30T23:00:00Z'); // 1 dic 00:00 Madrid
const WINDOW_END = Date.parse('2026-12-31T23:00:00Z'); // 1 ene 00:00 Madrid

export function isWrappedSeason(now = Date.now()) {
  return now >= WINDOW_START && now < WINDOW_END;
}
