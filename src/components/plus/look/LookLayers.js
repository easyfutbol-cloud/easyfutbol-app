// Pinta las capas de un marco. Lo que se mueve va en una vista con el reloj
// nativo compartido (transform y opacidad): el SVG no se redibuja.
// Sin reloj, todo cae en un solo SVG.
import React, { memo } from 'react';
import { Animated, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { pulse } from '../../profile/legendMotion';

const flash = (clock, at) => clock.interpolate({ inputRange: [0, at, at + 0.02, at + 0.04, at + 0.07, at + 0.16, 1], outputRange: [0.75, 0.75, 1, 0.2, 1, 0.75, 0.75] });

function motion(layer, clock) {
  switch (layer.move) {
    case 'flash': return { opacity: flash(clock, 0.3) };
    case 'flashB': return { opacity: flash(clock, 0.7) };
    case 'glow': return { opacity: pulse(clock, 1, 0.55, 2) };
    case 'turn': return { transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${layer.turn}deg`] }) }] };
    default: return null;
  }
}

const Shapes = ({ shapes, paint }) => shapes.map((s, i) => (
  <Path key={i} d={s.d} opacity={s.opacity ?? 1} fill={s.fill ? paint[s.fill] : 'none'}
    stroke={s.stroke ? paint[s.stroke] : 'none'} strokeWidth={s.width || 0} strokeLinejoin="round" strokeLinecap="round" />
));

/** box: lado del lienzo cuadrado; u: píxeles por unidad. */
function LookLayers({ layers, paint, box, u, clock }) {
  const side = box * u;
  const style = { position: 'absolute', left: 0, top: 0, width: side, height: side };
  const art = (shapes) => <Svg width={side} height={side} viewBox={`0 0 ${box} ${box}`}><Shapes shapes={shapes} paint={paint} /></Svg>;
  if (!clock) return <View style={style}>{art(layers.flatMap((layer) => layer.shapes))}</View>;
  return layers.map((layer, i) => <Animated.View key={i} style={[style, motion(layer, clock)]}>{art(layer.shapes)}</Animated.View>);
}

export default memo(LookLayers);
