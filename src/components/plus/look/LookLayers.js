// Pinta las capas de una placa o un marco. Lo que se mueve va en una vista con
// el reloj nativo compartido (transform y opacidad): el SVG no se redibuja.
// Sin reloj, todo cae en un solo SVG.
import React, { memo } from 'react';
import { Animated, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { pulse } from '../../profile/legendMotion';

const NONE = { move: null };
const repeat = (clock, times, from, to) => {
  const inputRange = [];
  const outputRange = [];
  for (let i = 0; i < times; i += 1) {
    inputRange.push(i / times + (i ? 0.0001 : 0), (i + 1) / times);
    outputRange.push(from, to);
  }
  return clock.interpolate({ inputRange, outputRange });
};
/** Un recorrido por vuelta que empieza en `phase`: keys = [[0, valor], …, [1, valor]]. El salto de 1 a 0 debe caer invisible. */
export function phased(phase, keys) {
  const next = keys.findIndex(([at]) => at > phase);
  const [[a, va], [b, vb]] = [keys[next - 1], keys[next]];
  const start = va + ((vb - va) * (phase - a)) / (b - a);
  const points = [[0, start], ...keys.slice(next).map(([at, v]) => [at - phase, v])];
  if (phase > 0) points.push([1 - phase + 0.0001, keys[0][1]], ...keys.slice(1, next).filter(([at]) => at < phase).map(([at, v]) => [at - phase + 1, v]), [1, start]);
  return { inputRange: points.map(([at]) => at), outputRange: points.map(([, v]) => v) };
}
const fall = (clock, phase, u) => ({
  opacity: clock.interpolate(phased(phase, [[0, 0], [0.15, 1], [0.85, 1], [1, 0]])),
  transform: [{ translateY: clock.interpolate(phased(phase, [[0, -56 * u], [1, 56 * u]])) }],
});
const pop = (clock, phase) => ({
  opacity: clock.interpolate(phased(phase, [[0, 0], [0.08, 1], [0.5, 1], [0.72, 0], [1, 0]])),
  transform: [{ scale: clock.interpolate(phased(phase, [[0, 0.15], [0.3, 1], [0.72, 1.12], [1, 1.12]])) }],
});
const swing = (clock, a, b) => clock.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: [0, a, b, 0].map((n) => `${n}deg`) });
const flash = (clock, at) => clock.interpolate({ inputRange: [0, at, at + 0.02, at + 0.04, at + 0.07, at + 0.16, 1], outputRange: [0.75, 0.75, 1, 0.2, 1, 0.75, 0.75] });

function motion(layer, clock, u) {
  switch (layer.move) {
    case 'flameSlow': return { transform: [{ scaleY: pulse(clock, 1, 1.14, 3) }] };
    case 'flame': return { transform: [{ scaleY: pulse(clock, 1.12, 0.98, 4) }] };
    case 'flameFast': return { transform: [{ scaleY: pulse(clock, 0.96, 1.2, 6) }] };
    case 'ember': return { opacity: repeat(clock, 2, 1, 0), transform: [{ translateY: repeat(clock, 2, 34 * u, -34 * u) }] };
    case 'flash': return { opacity: flash(clock, 0.3) };
    case 'flashB': return { opacity: flash(clock, 0.7) };
    case 'glow': return { opacity: pulse(clock, 1, 0.55, 2) };
    case 'glowB': return { opacity: pulse(clock, 0.5, 1, 3) };
    case 'sway': return { transform: [{ rotate: swing(clock, -11, 11) }] };
    case 'swayB': return { transform: [{ rotate: swing(clock, 12, -9) }] };
    case 'flag': return { transform: [{ translateX: pulse(clock, -8 * u, 8 * u, 2) }, { scaleY: pulse(clock, 0.94, 1.1, 2) }] };
    case 'drift': return { transform: [{ translateX: repeat(clock, 1, 0, -180 * u) }] };
    case 'driftBack': return { transform: [{ translateX: repeat(clock, 1, -180 * u, 0) }] };
    case 'driftFast': return { transform: [{ translateX: repeat(clock, 2, 0, -180 * u) }] };
    case 'spin': return { transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] };
    case 'fall': return fall(clock, 0, u);
    case 'fallB': return fall(clock, 0.5, u);
    case 'pop': return pop(clock, layer.phase || 0);
    case 'sun': return { transform: [{ translateY: pulse(clock, 7 * u, -5 * u, 1) }] };
    case 'tick': return { transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '60deg'] }) }] };
    case 'turn': return { transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${layer.turn}deg`] }) }] };
    default: return NONE;
  }
}

const Shapes = ({ shapes, paint }) => shapes.map((s, i) => (
  <Path key={i} d={s.d} opacity={s.opacity ?? 1} fill={s.fill ? paint[s.fill] : 'none'}
    stroke={s.stroke ? paint[s.stroke] : 'none'} strokeWidth={s.width || 0} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap={s.dash ? 'butt' : 'round'} />
));

/** width × height: lienzo del dibujo; u: píxeles por unidad. */
function LookLayers({ layers, paint, width, height, u, clock }) {
  const box = { position: 'absolute', left: 0, top: 0, width: width * u, height: height * u };
  if (!clock) {
    return (
      <Svg style={box} width={width * u} height={height * u} viewBox={`0 0 ${width} ${height}`}>
        {layers.map((layer, i) => <Shapes key={i} shapes={layer.shapes} paint={paint} />)}
      </Svg>
    );
  }
  return layers.map((layer, i) => {
    const w = layer.width || width;
    const art = <Svg width={w * u} height={(height + (layer.move ? 14 : 0)) * u} viewBox={`0 0 ${w} ${height + (layer.move ? 14 : 0)}`}><Shapes shapes={layer.shapes} paint={paint} /></Svg>;
    if (!layer.move) return <View key={i} style={box}>{art}</View>;
    const [px, py] = layer.pivot || (layer.turn ? [width / 2, height / 2] : [w / 2, height + 14]);
    return (
      <Animated.View key={i} style={[box, { width: w * u, height: (height + 14) * u, transformOrigin: [px * u, py * u, 0] }, motion(layer, clock, u)]}>
        {art}
      </Animated.View>
    );
  });
}

export default memo(LookLayers);
