// Qué pone en el reverso de la carta. Solo textos y números: el dibujo está en
// components/profile/CardBack.js.
import { ATTRIBUTE_NAMES } from './profileTheme';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function monthAndYear(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? `${MONTHS[date.getMonth()]} de ${date.getFullYear()}` : null;
}

const row = (value, one, many) => ({ value: Number(value), label: Number(value) === 1 ? one : many });

/**
 * Reverso de la carta del perfil: lo que el jugador enseña de sus partidos.
 * `back` lo manda el servidor ya sin las estadísticas que tiene ocultas; con un
 * servidor antiguo no llega y quedan los partidos, que ya van en la carta.
 */
export function profileCardBack({ back, card, theme }) {
  const keeper = card?.position === 'goalkeeper';
  const rows = [
    row(back?.matches ?? card?.matches_played ?? 0, 'partido', 'partidos'),
    ...(keeper ? [row(back?.saves, 'parada', 'paradas')] : []),
    row(back?.goals, 'gol', 'goles'),
    row(back?.assists, 'asistencia', 'asistencias'),
    row(back?.best_streak, 'semana seguida', 'semanas seguidas'),
    row(back?.mvps, 'MVP', 'MVPs'),
    ...(keeper ? [] : [row(back?.saves, 'parada', 'paradas')]),
  ].filter((item, index) => index === 0 || item.value > 0).slice(0, 4);
  const since = monthAndYear(back?.member_since);
  return { rows, line: since ? `Miembro desde ${since}` : null, title: theme?.title || null };
}

/** Reverso de una carta del álbum: cómo estaba el jugador cuando la ganó. */
export function albumCardBack({ card, theme }) {
  const best = [...(card?.attributes || [])].filter((item) => Number.isFinite(Number(item.value))).sort((a, b) => b.value - a.value).slice(0, 2);
  const line = card?.founder_no ? `Founder Nº ${card.founder_no}` : theme?.week ? `Semana ${theme.week} · ${theme.dates}` : theme?.dates || null;
  return {
    rows: [
      { value: Number(card?.overall || 0), label: 'media' },
      row(card?.matches_played || 0, 'partido', 'partidos'),
      ...best.map((item) => ({ value: Number(item.value), label: ATTRIBUTE_NAMES[item.key] || item.label })),
    ],
    line,
    title: theme?.title || null,
  };
}
