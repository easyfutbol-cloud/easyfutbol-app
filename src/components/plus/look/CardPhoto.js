// La foto de una carta con el marco del vestuario, en los colores de la carta
// (`paint`; la carta Plus usa los del socio). La foto se reduce un poco
// para que el marco quepa entre la media y el borde. Coordenadas de la carta (200x290).
import React from 'react';
import { View } from 'react-native';
import { SocialAvatar } from '../../social/SocialComponents';
import { LookAvatar } from './PlayerLook';

const CENTER = { x: 133.5, y: 78.5 };
const PHOTO = 63;
const RING = 3;
const HALF = PHOTO / 2 + RING;

export default function CardPhoto({ look, paint, uri, name, u, animated, children }) {
  return (
    <View style={{ position: 'absolute', left: (CENTER.x - HALF) * u, top: (CENTER.y - HALF) * u }}>
      <LookAvatar look={look} paint={paint} size={PHOTO * u} ring={RING * u} animated={animated}>
        <SocialAvatar uri={uri} name={name} size={PHOTO * u} />
      </LookAvatar>
      {children}
    </View>
  );
}
