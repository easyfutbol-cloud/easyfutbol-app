import { Linking, Share } from 'react-native';
import { api } from '../api/client';

// Enlace público del partido: abre una página con vista previa en WhatsApp y el
// botón lleva al partido en la app (o a descargarla).
export function matchLinkUrl(matchId) {
  const base = String(api?.defaults?.baseURL || 'https://api.easyfutbol.es/api').replace(/\/api\/?$/, '');
  return `${base}/partido/${matchId}`;
}

const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

export function formatInviteWhen(startsAt) {
  const date = startsAt ? new Date(startsAt) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const day = date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const time = date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return `${capitalize(day)} · ${time}`;
}

export function spotsText(spotsLeft) {
  const left = Math.max(0, Number(spotsLeft) || 0);
  return left === 1 ? 'Queda 1 plaza' : `Quedan ${left} plazas`;
}

/** El enlace va solo en la última línea para que WhatsApp lo haga pulsable y saque la vista previa. */
export function buildInviteMessage({ matchId, title, startsAt, place, spotsLeft }) {
  const lines = [
    `⚽ ¿Te vienes? ${title || 'Partido EasyFutbol'}`,
    [formatInviteWhen(startsAt), place].filter(Boolean).join(' · '),
    Number(spotsLeft) > 0 ? spotsText(spotsLeft) : '',
    matchLinkUrl(matchId),
  ];
  return lines.filter(Boolean).join('\n');
}

/** Solo mide: nunca molesta al jugador si falla. */
export function trackMatchLink(matchId, event) {
  if (!matchId) return;
  api.post(`/matches/${matchId}/link-events`, { event }).catch(() => {});
}

/** Abre WhatsApp con el mensaje listo para elegir a quién; si no está, la hoja de compartir. */
export async function inviteByWhatsApp(invite) {
  const message = buildInviteMessage(invite);
  trackMatchLink(invite.matchId, 'share');
  try {
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`);
  } catch {
    try {
      await Share.share({ message });
    } catch {}
  }
}

export async function shareMatchLink(invite) {
  const message = buildInviteMessage(invite);
  try {
    const result = await Share.share({ message });
    if (result?.action !== Share.dismissedAction) trackMatchLink(invite.matchId, 'share');
  } catch {}
}
