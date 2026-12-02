// Temporada del wrapped: el resumen de 2026 se anuncia en Inicio del 1 de
// diciembre al 31 de enero (hora de Madrid). Fuera de esas fechas sigue
// accesible desde Estadísticas.
export const WRAPPED_YEAR = 2026;
const WINDOW_START = Date.parse('2026-11-30T23:00:00Z'); // 1 dic 00:00 Madrid
const WINDOW_END = Date.parse('2027-01-31T23:00:00Z'); // 1 feb 00:00 Madrid

export function isWrappedSeason(now = Date.now()) {
  return now >= WINDOW_START && now < WINDOW_END;
}
