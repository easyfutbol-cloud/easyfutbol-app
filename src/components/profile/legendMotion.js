// Movimiento de las cartas legendarias: un único reloj compartido (0→1 en
// CYCLE_MS, en bucle) que mueven todas las legendarias a la vez, para que una
// vitrina con varias no lance un bucle por carta. Va sin driver nativo porque
// anima propiedades de SVG (opacidad, radio, posición).
import { useContext, useEffect, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { AccessibilityInfo, Animated, Easing } from 'react-native';
import { Circle, G, Line, Path, Rect } from 'react-native-svg';

export const CYCLE_MS = 6000;

export const AnimatedG = Animated.createAnimatedComponent(G);
export const AnimatedPath = Animated.createAnimatedComponent(Path);
export const AnimatedCircle = Animated.createAnimatedComponent(Circle);
export const AnimatedRect = Animated.createAnimatedComponent(Rect);
export const AnimatedLine = Animated.createAnimatedComponent(Line);

let clock = null;
let users = 0;
let nativeUsers = 0;
let loop = null;
// Segundo reloj, con driver nativo: mueve vistas (transform/opacidad) sin
// pasar por JavaScript ni redibujar el SVG en cada fotograma.
let nativeClock = null;
let nativeLoop = null;

function startJs() {
  if (!clock) clock = new Animated.Value(0);
  if (!loop) {
    loop = Animated.loop(Animated.timing(clock, { toValue: 1, duration: CYCLE_MS, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
  }
}

function stopJs() {
  if (loop) loop.stop();
  loop = null;
  if (clock) clock.setValue(0);
}

function startNative() {
  if (!nativeClock) nativeClock = new Animated.Value(0);
  if (!nativeLoop) {
    nativeLoop = Animated.loop(Animated.timing(nativeClock, { toValue: 1, duration: CYCLE_MS, easing: Easing.linear, useNativeDriver: true }));
    nativeLoop.start();
  }
}

function stopNative() {
  if (nativeLoop) nativeLoop.stop();
  nativeLoop = null;
  if (nativeClock) nativeClock.setValue(0);
}

/** true si el móvil tiene activado "Reducir movimiento" (iOS y Android). */
export function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (alive) setReduceMotion(value); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { alive = false; sub?.remove?.(); };
  }, []);
  return reduceMotion;
}

function acquireNative() { nativeUsers += 1; startNative(); }
function releaseNative() { nativeUsers -= 1; if (nativeUsers === 0) stopNative(); }
function acquireBoth() { users += 1; startJs(); acquireNative(); }
function releaseBoth() { users -= 1; if (users === 0) stopJs(); releaseNative(); }

// Cuenta como usuario del reloj solo mientras su pantalla está delante: una
// carta o portada que queda debajo en la pila deja de mover el reloj. Se hace
// con los eventos de navegación y no con estado, porque la pantalla de debajo
// está congelada (freezeOnBlur) y no volvería a renderizarse para soltarlo.
function useWhileScreenFocused(active, acquire, release) {
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    if (!active) return undefined;
    let held = false;
    const take = () => { if (!held) { held = true; acquire(); } };
    const drop = () => { if (held) { held = false; release(); } };
    if (!navigation || navigation.isFocused()) take();
    const unsubscribe = navigation ? [navigation.addListener('focus', take), navigation.addListener('blur', drop)] : [];
    return () => { unsubscribe.forEach((off) => off()); drop(); };
  }, [active, navigation, acquire, release]);
}

/**
 * Reloj de las legendarias, o null si no hay que animar (carta normal,
 * captura para compartir, o el usuario tiene "Reducir movimiento").
 */
export function useLegendClock(enabled) {
  const reduceMotion = useReduceMotion();
  const active = enabled && !reduceMotion;
  useWhileScreenFocused(active, acquireBoth, releaseBoth);
  if (!active) return null;
  if (!clock) clock = new Animated.Value(0);
  return clock;
}

/**
 * Igual que useLegendClock, pero devuelve los dos relojes: `js` para
 * propiedades de SVG y `native` para transform/opacidad de vistas.
 */
export function useLegendClocks(enabled) {
  const js = useLegendClock(enabled);
  if (!js) return { js: null, native: null };
  if (!nativeClock) nativeClock = new Animated.Value(0);
  return { js, native: nativeClock };
}

/**
 * Solo el reloj nativo (o null): para lo que se mueve entero en capas nativas,
 * como las portadas. No arranca el bucle de JavaScript.
 */
export function useNativeLegendClock(enabled) {
  const reduceMotion = useReduceMotion();
  const active = enabled && !reduceMotion;
  useWhileScreenFocused(active, acquireNative, releaseNative);
  if (!active) return null;
  if (!nativeClock) nativeClock = new Animated.Value(0);
  return nativeClock;
}

/** Parpadeo: sube de `min` a `max` y vuelve, una vez por ciclo, empezando en `phase` (0–0.8). */
export function twinkle(clockValue, phase, min, max, length = 0.18) {
  const p = Math.min(Math.max(phase, 0.01), 0.98 - length);
  return clockValue.interpolate({ inputRange: [0, p, p + length / 2, p + length, 1], outputRange: [min, min, max, min, min] });
}

/** Pulso suave: `cycles` latidos por ciclo entre `min` y `max`. */
export function pulse(clockValue, min, max, cycles = 2) {
  const inputRange = [];
  const outputRange = [];
  for (let i = 0; i <= cycles * 2; i += 1) {
    inputRange.push(i / (cycles * 2));
    outputRange.push(i % 2 === 0 ? min : max);
  }
  return clockValue.interpolate({ inputRange, outputRange });
}
