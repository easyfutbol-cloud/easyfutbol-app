// Marco del vestuario Plus alrededor de la foto. Quien no lleva marco Plus
// conserva el que canjeó con EasyPoints.
import React from 'react';
import { View } from 'react-native';
import { FramedAvatar } from '../../engagement/Cosmetics';
import { useNativeLegendClock } from '../../profile/legendMotion';
import { hasPlusFrame, paintFor } from '../../../utils/plusLook';
import LookLayers from './LookLayers';
import { FRAME_BOX, FRAME_PHOTO, frameLayers } from './lookArt';

/**
 * Marco alrededor de la foto (`children`, de `size`). Ocupa lo mismo que el
 * aro liso de siempre (size + 2·ring): el dibujo sobresale sin mover nada.
 * paint: colores de la carta en la que va; sin ella, los que eligió el socio.
 */
export function LookAvatar({ look, frame, size, ring = Math.max(3, Math.round(size * 0.06)), animated = false, paint, children }) {
  const plus = hasPlusFrame(look);
  const clock = useNativeLegendClock(animated && plus);
  if (!plus) return <FramedAvatar frame={frame} size={size} ring={ring}>{children}</FramedAvatar>;
  const u = size / FRAME_PHOTO;
  const box = size + ring * 2;
  const offset = (box - FRAME_BOX * u) / 2;
  return (
    <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: offset, top: offset, width: FRAME_BOX * u, height: FRAME_BOX * u }}>
        <LookLayers layers={frameLayers(look.frame)} paint={paint || paintFor(look.paint)} box={FRAME_BOX} u={u} clock={clock} />
      </View>
      {children}
    </View>
  );
}
