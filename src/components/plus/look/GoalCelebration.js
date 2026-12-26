// Celebración de gol del vestuario Plus. GoalBurst es el efecto suelto (vista
// previa del vestuario); GoalCelebration lo pone a pantalla completa con la
// foto. Un solo valor con driver nativo mueve todas las piezas y se para solo.
// Con "Reducir movimiento" sale quieta, sin partículas.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { SocialAvatar } from '../../social/SocialComponents';
import { hasCelebration, paintFor } from '../../../utils/plusLook';
import { LookAvatar } from './PlayerLook';

export const BURST_MS = 1800;
export const FULL_MS = 2600;
const BOLT = 'M16 0L2 40H12L6 72L26 28H15L24 0Z';

/** Piezas del efecto, siempre las mismas para cada tipo. Exportado para los tests. */
export function burstBits(kind, width, height) {
  const count = kind === 'descarga' ? 14 : kind === 'confeti' ? 36 : 32;
  return Array.from({ length: count }, (_, i) => {
    const size = 7 + ((i * 5) % 9);
    if (kind === 'confeti') {
      return { x: ((i * 0.381966) % 1) * width, y: 0, turn: 0, from: -30 - (((i * 47) % 100) / 100) * height * 0.8, to: height + 30, w: size, h: size * 1.7, radius: 2, spin: i % 2 ? 540 : -420, late: ((i * 7) % 6) * 0.04 };
    }
    const reach = Math.min(width, height) * (kind === 'descarga' ? 0.5 : 0.36 + ((i * 37) % 30) / 100);
    return { x: width / 2, y: height / 2, turn: (i / count) * 360, from: kind === 'descarga' ? -40 : 0, to: -reach, w: kind === 'descarga' ? 26 : size, h: kind === 'descarga' ? 72 : size, radius: size, spin: 0, late: (i % 3) * 0.04 };
  });
}

function Bits({ kind, paint, clock, width, height }) {
  const bits = useMemo(() => burstBits(kind, width, height), [kind, width, height]);
  const tones = [paint.l, paint.m, '#ffffff', paint.m];
  return bits.map((bit, i) => {
    const a = 0.06 + bit.late;
    const b = kind === 'confeti' ? 0.7 + bit.late : 0.62 + bit.late;
    const range = { inputRange: [0, a, b, 1.01], extrapolate: 'clamp' };
    const travel = kind === 'confeti'
      ? clock.interpolate({ inputRange: [0, a, 1.01], outputRange: [bit.from, bit.from, bit.to] })
      : clock.interpolate({ inputRange: [0, a, a + 0.14, b, 1.01], outputRange: [bit.from, bit.from, bit.to * 0.72, bit.to, bit.to * 1.04] });
    return (
      <View key={i} style={{ position: 'absolute', left: bit.x, top: bit.y, width: 0, height: 0, transform: [{ rotate: `${bit.turn}deg` }] }}>
        <Animated.View style={{
          width: bit.w, height: bit.h, marginLeft: -bit.w / 2, marginTop: -bit.h / 2,
          borderRadius: bit.radius, backgroundColor: kind === 'descarga' ? 'transparent' : tones[i % 4],
          opacity: clock.interpolate({ ...range, outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: travel },
            { rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${bit.spin}deg`] }) },
            { scale: kind === 'confeti' ? 1 : clock.interpolate({ ...range, outputRange: [0.3, 1, 0.9, 0.2] }) },
          ],
        }}
        >
          {kind === 'descarga' ? <Svg width={26} height={72} viewBox="0 0 26 72"><Path d={BOLT} fill={tones[i % 4]} /></Svg> : null}
        </Animated.View>
      </View>
    );
  });
}

/** Arranca al montarse y avisa al terminar. still: null hasta saber si hay que reducir movimiento. */
function usePlayOnce(duration, onDone) {
  const clock = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((value) => { if (alive) setStill(Boolean(value)); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (still === null) return undefined;
    let animation = null;
    if (still) clock.setValue(0.5);
    else {
      animation = Animated.timing(clock, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true });
      animation.start();
    }
    const timer = setTimeout(() => done.current?.(), duration);
    return () => { clearTimeout(timer); animation?.stop(); };
  }, [still, clock, duration]);
  return { clock, still };
}

function Shout({ clock, paint, size }) {
  return (
    <Animated.Text
      numberOfLines={1}
      style={[styles.shout, {
        fontSize: size, lineHeight: size * 1.2, textShadowColor: paint.x,
        opacity: clock.interpolate({ inputRange: [0, 0.07, 0.86, 1], outputRange: [0, 1, 1, 0] }),
        transform: [{ scale: clock.interpolate({ inputRange: [0, 0.1, 0.18, 0.86, 1], outputRange: [0.3, 1.18, 1, 1, 1.1] }) }],
      }]}
    >
      ¡GOL!
    </Animated.Text>
  );
}

const Wave = ({ clock, paint, size }) => (
  <Animated.View style={{
    position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 9, borderColor: paint.l,
    opacity: clock.interpolate({ inputRange: [0, 0.06, 0.34, 1], outputRange: [0, 0.9, 0, 0] }),
    transform: [{ scale: clock.interpolate({ inputRange: [0, 0.34, 1], outputRange: [0.4, 2.5, 2.5] }) }],
  }}
  />
);

/** Efecto sobre un hueco de width × height. Se monta para reproducirlo; para repetir, cambia la `key`. */
export function GoalBurst({ goal, paint: paintKey, width, height, onDone }) {
  const paint = paintFor(paintKey);
  const { clock, still } = usePlayOnce(BURST_MS, onDone);
  if (still === null) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { overflow: 'hidden' }]}>
      {still ? null : <><Wave clock={clock} paint={paint} size={110} /><Bits kind={goal} paint={paint} clock={clock} width={width} height={height} /></>}
      <Shout clock={clock} paint={paint} size={66} />
    </View>
  );
}

/** Pantalla completa: foto con su marco, efecto, nombre y cuántos marcó. Tocar la salta. */
export default function GoalCelebration({ look, name, avatarUrl, goals = 1, onDone }) {
  const { width, height } = useWindowDimensions();
  const paint = paintFor(look?.paint);
  const { clock, still } = usePlayOnce(FULL_MS, onDone);
  const enter = { opacity: clock.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 1, 1] }) };
  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={onDone} accessibilityRole="button" accessibilityLabel={`¡Gol de ${name}! ${goals} ${goals === 1 ? 'gol' : 'goles'}`} accessibilityHint="Toca para saltar la celebración">
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, { opacity: clock.interpolate({ inputRange: [0, 0.93, 1], outputRange: [1, 1, 0] }) }]}>
        <LinearGradient colors={[paint.d, paint.x, paint.d]} style={StyleSheet.absoluteFill} />
        {still === false ? <><Wave clock={clock} paint={paint} size={190} /><Bits kind={look.goal} paint={paint} clock={clock} width={width} height={height} /></> : null}
        <Animated.View style={enter}>
          <LookAvatar look={look} size={150} ring={5}><SocialAvatar uri={avatarUrl} name={name} size={150} /></LookAvatar>
        </Animated.View>
        <View style={{ height: 34 }} />
        <Shout clock={clock} paint={paint} size={Math.min(96, width * 0.24)} />
        <Animated.Text numberOfLines={1} style={[styles.name, enter]}>{name}</Animated.Text>
        <Animated.Text style={[styles.goals, { color: paint.l }, enter]}>{goals === 1 ? '1 gol en el partido' : `${goals} goles en el partido`}</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

/** Para ver la de cualquier jugador del acta. player: { name, avatar_url, goals, look } o null. */
export function GoalCelebrationModal({ player, onClose }) {
  return (
    <Modal visible={Boolean(player)} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {player && hasCelebration(player) ? <GoalCelebration look={player.look} name={player.name} avatarUrl={player.avatar_url} goals={player.goals} onDone={onClose} /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  shout: { color: '#fff', fontWeight: '900', fontStyle: 'italic', textAlign: 'center', paddingHorizontal: 12, textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 1 },
  name: { color: '#fff', fontSize: 24, fontWeight: '900', marginTop: 6, maxWidth: '86%' },
  goals: { fontSize: 16, fontWeight: '800', marginTop: 4 },
});
