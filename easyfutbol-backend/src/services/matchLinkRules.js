// Reglas del enlace público de un partido (/partido/<id>): qué se cuenta en la
// vista previa de WhatsApp y en la página puente. Sin base de datos, para probarlas.

export const LINK_EVENTS_FROM_APP = ['share', 'app_open', 'booking'];

export const isAppLinkEvent = (event) => typeof event === 'string' && LINK_EVENTS_FROM_APP.includes(event);

// Los que piden la página para pintar la vista previa (WhatsApp, Telegram…) no son
// personas abriendo el enlace: no cuentan como apertura.
const BOT_PATTERN = /bot|crawl|spider|preview|whatsapp|facebookexternalhit|facebookcatalog|telegram|slack|discord|skype|linkedin|embedly|pinterest|vkshare|quora|redditbot|applebot|curl|wget|python|node-fetch|axios|go-http|headless/i;

export const isBotUserAgent = (userAgent) => !userAgent || BOT_PATTERN.test(String(userAgent));

const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

export function formatMatchWhen(startsAt) {
  const date = startsAt instanceof Date ? startsAt : new Date(startsAt);
  if (Number.isNaN(date.getTime())) return '';
  const day = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  const time = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  return `${capitalize(day)} · ${time}`;
}

export function spotsLabel(spotsLeft) {
  const left = Math.max(0, Number(spotsLeft) || 0);
  return left === 1 ? 'Queda 1 plaza' : `Quedan ${left} plazas`;
}

/**
 * row: { title, starts_at, status, field_name, city, location_name, spots_remaining }
 * state: open | full | past | cancelled
 */
export function describeMatchLink(row, now = new Date()) {
  const startsAt = new Date(row.starts_at);
  const spotsLeft = Math.max(0, Number(row.spots_remaining) || 0);
  let state = 'open';
  if (row.status === 'cancelled') state = 'cancelled';
  else if (!(startsAt > now) || !['scheduled', 'open', 'full'].includes(row.status)) state = 'past';
  else if (spotsLeft <= 0 || row.status === 'full') state = 'full';

  const status = {
    open: spotsLabel(spotsLeft),
    full: 'Partido completo · apúntate a la lista de espera',
    past: 'Este partido ya se ha jugado',
    cancelled: 'Este partido se ha cancelado',
  }[state];
  const button = {
    open: 'Reservar mi plaza en la app',
    full: 'Ver el partido en la app',
    past: 'Ver próximos partidos',
    cancelled: 'Ver próximos partidos',
  }[state];

  const place = [row.field_name, row.city || row.location_name].filter(Boolean)
    .filter((part, index, parts) => parts.findIndex((p) => String(p).toLowerCase() === String(part).toLowerCase()) === index)
    .join(', ');

  return {
    state,
    spotsLeft: state === 'open' ? spotsLeft : 0,
    title: row.title || 'Partido EasyFutbol',
    when: formatMatchWhen(row.starts_at),
    place,
    status,
    button,
  };
}
