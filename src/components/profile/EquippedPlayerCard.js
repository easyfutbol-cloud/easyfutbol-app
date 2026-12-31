import React from 'react';
import PlayerCard from './PlayerCard';
import WeeklyCard from './WeeklyCard';
import { CARD_BY_KEY, cardWithoutRating } from '../../utils/weeklyCards';

/**
 * La carta del jugador con el diseño que lleva puesto (una carta semanal que
 * ha ganado) y su media de hoy. Sin diseño se ve la clásica de su rango. Mientras
 * no tiene media (menos de 3 partidos en la temporada) conserva el diseño, con guiones. look: su marco Plus, alrededor de la foto.
 */
export default function EquippedPlayerCard({ equippedKey, card, name, nickname, avatarUrl, width = 230, animated = true, look = null, ...rest }) {
  const theme = equippedKey ? CARD_BY_KEY[equippedKey] : null;
  if (theme && card) {
    return <WeeklyCard theme={theme} card={cardWithoutRating(card)} name={name} nickname={nickname} avatarUrl={avatarUrl} width={width} animated={animated} look={look} />;
  }
  return <PlayerCard card={card} name={name} nickname={nickname} avatarUrl={avatarUrl} width={width} look={look} animated={animated} {...rest} />;
}
