// Una firma que se escribe sola: cada trazo se descubre a su tiempo, según lo
// largo que es, y entre trazo y trazo la pluma se levanta un instante.
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SIGNATURES } from './signatures';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const LIFT = 90; // pausa entre trazos, en unidades de longitud
const MARGIN = 40; // esconde del todo la punta redonda antes de empezar

export default function SignatureInk({ who, width, play, delay = 0, duration = 1800, still = false, color = '#1f2a44', label }) {
  const { width: w, height: h, strokes } = SIGNATURES[who];
  const progress = useRef(new Animated.Value(still ? 1 : 0)).current;
  const spans = useMemo(() => {
    const total = strokes.reduce((sum, s) => sum + s.len + LIFT, -LIFT);
    let at = 0;
    return strokes.map((s) => {
      const span = [at / total, Math.min(1, (at + s.len) / total)];
      at += s.len + LIFT;
      return span;
    });
  }, [strokes]);

  useEffect(() => {
    if (still) { progress.setValue(1); return undefined; }
    if (!play) return undefined;
    const run = Animated.timing(progress, { toValue: 1, delay, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [delay, duration, play, progress, still]);

  return (
    <Svg width={width} height={(width * h) / w} viewBox={`0 0 ${w} ${h}`} accessibilityRole="image" accessibilityLabel={label}>
      {strokes.map((s, i) => (
        <AnimatedPath
          key={s.d} d={s.d} fill="none" stroke={color} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={[s.len + 1, s.len + MARGIN * 2]}
          strokeDashoffset={progress.interpolate({ inputRange: spans[i], outputRange: [s.len + MARGIN, 0], extrapolate: 'clamp' })}
        />
      ))}
    </Svg>
  );
}
