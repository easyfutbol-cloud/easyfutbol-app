// Carta que se mueve con el dedo: al arrastrar de lado se inclina en 3D con un
// brillo que la sigue, y al tocarla (o arrastrar bastante) se da la vuelta.
// Todo el movimiento va en capas nativas; el dibujo de la carta no se repinta.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { Path } from 'react-native-svg';
import { CARD_RATIO, SHIELD } from './PlayerCard';
import { useReduceMotion } from './legendMotion';
import { NativeSweep } from './weeklyCardArt';

const DEGREES_PER_PIXEL = 0.6;
const MAX_TILT = 12;

/** Cara en la que se queda al soltar: la media vuelta más cercana, como mucho una más allá. */
export function settleAngle(start, dx, vx) {
  const projected = start + dx * DEGREES_PER_PIXEL + vx * 70;
  const from = Math.round(start / 180) * 180;
  return Math.max(from - 180, Math.min(from + 180, Math.round(projected / 180) * 180));
}

// El meneo que enseña que la carta se gira sale una vez por sesión, no en cada perfil.
let hintShown = false;

// startTurned: empieza enseñando el reverso (la carta recién salida del sobre).
// overlay: botones encima del anverso (la cámara de la foto); se apagan en cuanto la carta se mueve.
export default function FlipCard({ width = 230, back, children, label = 'Carta de jugador', hint = false, onFlip, overlay = null, startTurned = false }) {
  const height = width * CARD_RATIO;
  const reduceMotion = useReduceMotion();
  const reduceRef = useRef(reduceMotion);
  reduceRef.current = reduceMotion;
  // El reverso y el brillo no se montan hasta que se usan: la mayoría de cartas solo se miran.
  const [used, setUsed] = useState(startTurned);
  const [showingBack, setShowingBack] = useState(startTurned);
  const turn = useRef(new Animated.Value(startTurned ? 180 : 0)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const target = useRef(startTurned ? 180 : 0);
  const start = useRef(0);
  const touched = useRef(false);

  const settle = useCallback((angle, velocity = 0) => {
    const changed = angle !== target.current;
    target.current = angle;
    if (reduceRef.current) { turn.setValue(angle); tilt.setValue(0); }
    else {
      Animated.spring(turn, { toValue: angle, velocity, friction: 8, tension: 38, useNativeDriver: true }).start();
      Animated.spring(tilt, { toValue: 0, friction: 7, tension: 50, useNativeDriver: true }).start();
    }
    if (changed) {
      const nowBack = Math.abs(Math.round(angle / 180)) % 2 === 1;
      setShowingBack(nowBack);
      onFlip?.(nowBack);
    }
  }, [onFlip, tilt, turn]);

  const flip = useCallback(() => {
    touched.current = true;
    setUsed(true);
    settle(target.current + 180);
  }, [settle]);

  const pan = useMemo(() => PanResponder.create({
    // Solo se queda con los gestos claramente horizontales: en vertical manda el scroll.
    onMoveShouldSetPanResponder: (_e, g) => !reduceRef.current && Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      touched.current = true;
      setUsed(true);
      start.current = target.current;
      turn.stopAnimation((value) => { start.current = value; });
      tilt.stopAnimation();
    },
    onPanResponderMove: (_e, g) => {
      turn.setValue(start.current + g.dx * DEGREES_PER_PIXEL);
      tilt.setValue(Math.max(-MAX_TILT, Math.min(MAX_TILT, -g.dy * 0.12)));
    },
    onPanResponderRelease: (_e, g) => settle(settleAngle(start.current, g.dx, g.vx), g.vx),
    onPanResponderTerminate: () => settle(target.current),
  }), [settle, tilt, turn]);

  useEffect(() => {
    if (!hint || hintShown) return undefined;
    const timer = setTimeout(() => {
      if (touched.current || reduceRef.current || hintShown) return;
      hintShown = true;
      Animated.sequence([
        Animated.timing(turn, { toValue: -24, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(turn, { toValue: 0, friction: 5, tension: 40, useNativeDriver: true }),
      ]).start();
    }, 1200);
    return () => clearTimeout(timer);
  }, [hint, turn]);

  const layers = useMemo(() => {
    const phase = Animated.modulo(turn, 360);
    const rotateY = turn.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] });
    const rotateYBack = turn.interpolate({ inputRange: [-360, 360], outputRange: ['-180deg', '540deg'] });
    const rotateX = tilt.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] });
    // Cada cara se enciende o apaga justo de canto; así no depende de backfaceVisibility, que falla en Android.
    const side = (front) => phase.interpolate({ inputRange: [0, 89.9, 90, 270, 270.1, 360], outputRange: front ? [1, 1, 0, 0, 1, 1] : [0, 0, 1, 1, 0, 0] });
    return {
      front: { opacity: side(true), transform: [{ perspective: 900 }, { rotateX }, { rotateY }] },
      back: { opacity: side(false), transform: [{ perspective: 900 }, { rotateX }, { rotateY: rotateYBack }] },
      overlay: { opacity: phase.interpolate({ inputRange: [0, 2, 14, 346, 358, 360], outputRange: [1, 1, 0, 0, 1, 1] }) },
      // De frente el brillo queda fuera de la carta; entra al girarla
      frontShine: phase.interpolate({ inputRange: [0, 75, 285, 360], outputRange: [-230, 230, -230, 230] }),
      backShine: phase.interpolate({ inputRange: [0, 105, 180, 180.1, 255, 360], outputRange: [-230, -230, 230, -230, 230, 230] }),
    };
  }, [turn, tilt]);

  const shine = (center) => (
    <NativeSweep u={width / 200} angle={24} origin={[100, 145]} width={90} height={560} peak={0.5} center={center} content={<Path d={SHIELD} fill="#ffffff" />} />
  );

  return (
    <View style={[styles.wrap, { width, height }]} {...pan.panHandlers}>
      <Pressable onPress={flip} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={showingBack ? 'Vuelve a la parte de delante' : 'Le da la vuelta'}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, layers.front]} accessibilityElementsHidden={showingBack} importantForAccessibility={showingBack ? 'no-hide-descendants' : 'auto'}>
          {children}
          {used ? shine(layers.frontShine) : null}
        </Animated.View>
        {used ? (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, layers.back]} accessibilityElementsHidden={!showingBack} importantForAccessibility={showingBack ? 'auto' : 'no-hide-descendants'}>
            {back}
            {shine(layers.backShine)}
          </Animated.View>
        ) : null}
      </Pressable>
      {overlay ? <Animated.View pointerEvents={showingBack ? 'none' : 'box-none'} style={[StyleSheet.absoluteFill, layers.overlay]}>{overlay}</Animated.View> : null}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { alignSelf: 'center' } });
