import React from 'react';
import PlayerCard from './PlayerCard';
import WeeklyCard from './WeeklyCard';
import { CARD_BY_KEY } from '../../utils/weeklyCards';

/**
 * La carta del jugador con el diseño que lleva puesto (una carta semanal que
 * ha ganado) y su media de hoy. Sin diseño, o mientras la carta es
 * provisional, se ve la clásica de su rango. look: su marco Plus, alrededor de la foto.
 */
export default function EquippedPlayerCard({ equippedKey, card, name, nickname, avatarUrl, width = 230, animated = true, look = null, ...rest }) {
  const theme = equippedKey ? CARD_BY_KEY[equippedKey] : null;
  if (theme && card && !card.provisional) {
    return <WeeklyCard theme={theme} card={card} name={name} nickname={nickname} avatarUrl={avatarUrl} width={width} animated={animated} look={look} />;
  }
  return <PlayerCard card={card} name={name} nickname={nickname} avatarUrl={avatarUrl} width={width} look={look} animated={animated} {...rest} />;
}
