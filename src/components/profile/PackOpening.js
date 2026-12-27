// Abrir una carta nueva: el sobre se rasga con el dedo (o de un toque), sale la
// carta de espaldas con luz de su color y es el jugador quien le da la vuelta.
// El movimiento va en capas nativas; con "Reducir movimiento" el sobre da paso
// directamente a la carta.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, PanResponder, Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../api/client';
import { albumCardBack } from '../../utils/cardBack';
import { CARD_BY_KEY, PLUS_CARD_KEY, VIA_LABELS } from '../../utils/weeklyCards';
import { paintedTheme } from '../../utils/plusTint';
import CardBack from './CardBack';
import { Rays } from './CardProgressReveal';
import { NewCardShareModal } from './CardStories';
import FlipCard from './FlipCard';
import PackArt, { CUT_Y, PACK_ORANGE, PACK_RATIO } from './PackArt';
import WeeklyCard from './WeeklyCard';
import { useReduceMotion } from './legendMotion';
import { PLUS } from '../plus/plusTheme';

const SPARKS = 18;
/** A partir de aquí, al soltar, el sobre termina de abrirse solo. */
const TEAR_POINT = 0.55;
const to = (value, toValue, duration, easing = Easing.out(Easing.quad), delay = 0) => Animated.timing(value, { toValue, duration, easing, delay, useNativeDriver: true });
const spring = (value, toValue, friction = 6, tension = 50) => Animated.spring(value, { toValue, friction, tension, useNativeDriver: true });

// item: { key, via, card }. player: { name, nickname, avatarUrl }. left: sobres que quedan después.
// onOpened: en cuanto se rasga. onEquipped(key): se la ha puesto. onNext: cierra o pasa al siguiente.
export default function PackOpening({ item, ...props }) {
  const theme = item ? paintedTheme(CARD_BY_KEY[item.key], item.card) : null;
  return theme ? <Opening key={item.key} item={item} theme={theme} {...props} /> : null;
}

function Opening({ item, theme, player, equippedKey, left = 0, onOpened, onEquipped, onNext, onLater, look = null }) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const size = Math.min(width - 110, 270, (height - 400) / PACK_RATIO);
  const u = size / 200;
  const isPlus = item.key === PLUS_CARD_KEY; // sobre amatista, y al ponérsela va con su portada
  const tone = isPlus ? 'plus' : 'brand';
  const [phase, setPhase] = useState('sealed'); // sealed → back → front
  const [saving, setSaving] = useState(false);
  const [equipped, setEquipped] = useState(equippedKey === item.key);
  const [error, setError] = useState(null);
  const [sharing, setSharing] = useState(false);

  const v = useRef({
    enter: new Animated.Value(0), idle: new Animated.Value(0), shine: new Animated.Value(0), float: new Animated.Value(0), cut: new Animated.Value(0), open: new Animated.Value(0),
    rise: new Animated.Value(0), flash: new Animated.Value(0), spin: new Animated.Value(0), sparks: new Animated.Value(0), final: new Animated.Value(0),
  }).current;
  const opening = useRef(false);

  useEffect(() => {
    if (reduceMotion) { v.enter.setValue(1); return undefined; }
    const idle = Animated.loop(Animated.sequence([
      Animated.delay(900),
      ...[1, -1, 0.6, -0.6, 0].map((value) => to(v.idle, value, 90, Easing.linear)),
      Animated.delay(900),
    ]));
    const shine = Animated.loop(Animated.sequence([Animated.delay(700), to(v.shine, 1, 1300, Easing.inOut(Easing.quad)), Animated.delay(900), to(v.shine, 0, 0)]));
    const float = Animated.loop(Animated.sequence([to(v.float, 1, 1700, Easing.inOut(Easing.sin)), to(v.float, 0, 1700, Easing.inOut(Easing.sin))]));
    const spin = Animated.loop(to(v.spin, 1, 24000, Easing.linear));
    spring(v.enter, 1, 6, 45).start();
    [idle, shine, float, spin].forEach((loop) => loop.start());
    return () => { [idle, shine, float, spin].forEach((loop) => loop.stop()); Object.values(v).forEach((value) => value.stopAnimation()); };
  }, [reduceMotion, v]);

  const tear = useCallback(() => {
    if (opening.current) return;
    opening.current = true;
    onOpened?.(item.key);
    if (reduceMotion) {
      v.open.setValue(1); v.rise.setValue(1);
      setPhase('back');
      return;
    }
    v.idle.stopAnimation();
    to(v.cut, 1, 200, Easing.in(Easing.quad)).start(({ finished }) => {
      if (!finished) return;
      setPhase('back');
      v.flash.setValue(0.9);
      Animated.parallel([
        to(v.flash, 0, 500),
        to(v.open, 1, 620, Easing.in(Easing.quad)),
        to(v.sparks, 1, 1000),
        Animated.sequence([Animated.delay(140), spring(v.rise, 1, 6, 38)]),
      ]).start();
    });
  }, [item.key, onOpened, reduceMotion, v]);

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => !opening.current && Math.abs(g.dx) > 5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => { if (!opening.current) v.cut.setValue(Math.min(1, Math.abs(g.dx) / (size * 0.85))); },
    onPanResponderRelease: (_e, g) => {
      if (Math.abs(g.dx) / (size * 0.85) >= TEAR_POINT || Math.abs(g.vx) > 0.8) tear();
      else if (!opening.current) spring(v.cut, 0).start();
    },
    onPanResponderTerminate: () => { if (!opening.current) spring(v.cut, 0).start(); },
  }), [size, tear, v]);

  const turned = useCallback((showingBack) => {
    if (showingBack || phase === 'front') return;
    setPhase('front');
    if (reduceMotion) { v.final.setValue(1); return; }
    v.sparks.setValue(0);
    v.flash.setValue(0.35);
    Animated.parallel([to(v.flash, 0, 500), to(v.sparks, 1, 1000), spring(v.final, 1, 6, 50)]).start();
  }, [phase, reduceMotion, v]);

  const equip = async () => {
    try {
      setSaving(true);
      setError(null);
      await api.put('/weekly-cards/me/equipped', { card_key: item.key });
      if (isPlus) await api.put('/player-profile/me/cover', { code: `CARD:${PLUS_CARD_KEY}` }).catch(() => {});
      setEquipped(true);
      onEquipped?.(item.key);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudo cambiar tu carta');
    } finally {
      setSaving(false);
    }
  };

  const color = theme.rim[1];
  const burst = width * 1.7;
  const front = phase === 'front';
  const close = front || phase === 'back' ? onNext : onLater;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <LinearGradient colors={phase === 'sealed' ? (isPlus ? PLUS.hero : ['#17181c', '#0a0a0c', '#050506']) : [theme.base[0], '#0a0a0c', '#050506']} style={styles.page}>
        <View style={styles.header}>
          {front ? (
            <Animated.View style={{ alignItems: 'center', opacity: v.final, transform: [{ scale: v.final.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }] }} accessibilityLiveRegion="polite">
              <Text style={[styles.title, { color: theme.accent }]} numberOfLines={1} adjustsFontSizeToFit>{theme.title}</Text>
              <Text style={styles.sub}>{theme.level === 'legendary' ? 'Carta legendaria' : theme.level === 'special' ? 'Edición especial' : 'Ya está en tu álbum'}</Text>
            </Animated.View>
          ) : <Text style={styles.heading}>{phase === 'sealed' ? (isPlus ? '¡Ya eres Plus!' : '¡Tienes una carta nueva!') : 'Dale la vuelta'}</Text>}
        </View>

        <View style={{ width: size, height: size * PACK_RATIO }}>
          {/* Luz naranja detrás del sobre; al abrirlo sube de golpe y coge el color de la carta */}
            <Animated.View pointerEvents="none" style={{
              position: 'absolute', width: burst, height: burst, left: (size - burst) / 2, top: (size * PACK_RATIO - burst) / 2,
              opacity: v.rise.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.45], extrapolate: 'clamp' }),
              transform: [{ rotate: v.spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
            }}>
              <Rays color={phase === 'sealed' && !isPlus ? PACK_ORANGE : color} size={burst} />
            </Animated.View>

          {phase !== 'sealed' ? (
            <Animated.View style={{
              opacity: v.rise.interpolate({ inputRange: [0, 0.15], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [
                { translateY: v.rise.interpolate({ inputRange: [0, 1], outputRange: [70, 0] }) },
                { scale: v.rise.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) },
              ],
            }}>
              <FlipCard width={size} startTurned onFlip={turned} label={front ? `${theme.title}, media ${item.card?.overall}` : 'Carta nueva boca abajo'}
                back={<CardBack theme={theme} card={item.card} name={player?.nickname || player?.name} back={front ? albumCardBack({ card: item.card, theme }) : { rows: [] }} width={size} />}>
                <WeeklyCard theme={theme} card={item.card} name={player?.name} nickname={player?.nickname} avatarUrl={player?.avatarUrl} width={size} look={look} animated={front} />
              </FlipCard>
            </Animated.View>
          ) : null}

          {!front ? (
            <View style={StyleSheet.absoluteFill} pointerEvents={phase === 'sealed' ? 'auto' : 'none'} {...(phase === 'sealed' ? pan.panHandlers : null)}>
              <Pressable onPress={tear} disabled={phase !== 'sealed'} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Abrir el sobre">
                <Animated.View style={{
                  opacity: v.enter.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
                  transform: [
                    { scale: v.enter.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
                    { translateY: v.float.interpolate({ inputRange: [0, 1], outputRange: [4, -6] }) },
                    { rotate: v.idle.interpolate({ inputRange: [-1, 1], outputRange: ['-1.6deg', '1.6deg'] }) },
                  ],
                }}>
                  <Animated.View style={{
                    opacity: v.open.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
                    transform: [{ translateY: v.open.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.55] }) }],
                  }}>
                    <PackArt width={size} piece="body" tone={tone} shine={reduceMotion ? null : v.shine} />
                  </Animated.View>
                  <Animated.View style={[StyleSheet.absoluteFill, {
                    opacity: v.open.interpolate({ inputRange: [0, 0.5, 0.9], outputRange: [1, 1, 0], extrapolate: 'clamp' }),
                    transform: [
                      { translateX: v.open.interpolate({ inputRange: [0, 1], outputRange: [0, width * 0.6] }) },
                      { translateY: v.open.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.3] }) },
                      { rotate: v.open.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '50deg'] }) },
                    ],
                  }]}>
                    <PackArt width={size} piece="strip" tone={tone} shine={reduceMotion ? null : v.shine} />
                  </Animated.View>
                  {/* La luz que sale por el corte según avanza el dedo */}
                  <Animated.View pointerEvents="none" style={[styles.cut, {
                    top: CUT_Y * u - 4, left: 6 * u, width: 188 * u, backgroundColor: color, shadowColor: color,
                    opacity: v.open.interpolate({ inputRange: [0, 0.2], outputRange: [1, 0], extrapolate: 'clamp' }),
                    transform: [{ scaleX: v.cut }],
                  }]}>
                    <View style={styles.cutCore} />
                  </Animated.View>
                </Animated.View>
              </Pressable>
            </View>
          ) : null}

          <View pointerEvents="none" style={styles.center}>
            {Array.from({ length: SPARKS }, (_, i) => {
              const angle = (i / SPARKS) * Math.PI * 2 + (i % 3) * 0.25;
              const reach = size * (0.65 + (i % 4) * 0.16);
              return (
                <Animated.View key={i} style={[styles.spark, {
                  backgroundColor: i % 3 === 0 ? '#fff' : i % 3 === 1 ? color : theme.accent,
                  opacity: v.sparks.interpolate({ inputRange: [0, 0.02, 0.5, 1], outputRange: [0, 1, 0.9, 0] }),
                  transform: [
                    { translateX: v.sparks.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * reach] }) },
                    { translateY: v.sparks.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * reach] }) },
                    { scale: v.sparks.interpolate({ inputRange: [0, 1], outputRange: [1.5, 0.3] }) },
                  ],
                }]} />
              );
            })}
          </View>
        </View>

        <View style={styles.footer}>
          {front ? (
            <>
              <Text style={[styles.via, error && { color: '#f87171' }]}>{error || VIA_LABELS[item.via] || ''}</Text>
              <View style={styles.buttons}>
                <TouchableOpacity onPress={equip} disabled={saving || equipped} style={[styles.button, { backgroundColor: equipped ? '#2a2c32' : isPlus ? PLUS.accent : '#ff5a00' }]} accessibilityRole="button">
                  {saving ? <ActivityIndicator color="#fff" /> : <Text style={[styles.buttonText, isPlus && !equipped && { color: PLUS.ink }]} numberOfLines={1} adjustsFontSizeToFit>{equipped ? 'La llevas puesta' : isPlus ? 'Ponerme carta y portada' : 'Ponérmela'}</Text>}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setSharing(true)} style={[styles.button, styles.secondary]} accessibilityRole="button"><Text style={styles.buttonText}>Compartir</Text></TouchableOpacity>
              </View>
              <TouchableOpacity onPress={onNext} style={styles.link} accessibilityRole="button"><Text style={styles.linkText}>{left > 0 ? `Abrir el siguiente (${left})` : 'Cerrar'}</Text></TouchableOpacity>
            </>
          ) : phase === 'sealed' ? (
            <>
              <Text style={styles.hint}>Desliza el dedo por el sobre para abrirlo</Text>
              <TouchableOpacity onPress={onLater} style={styles.link} accessibilityRole="button"><Text style={styles.linkText}>Abrirlo luego</Text></TouchableOpacity>
            </>
          ) : <Text style={styles.hint}>Tócala o arrástrala</Text>}
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: v.flash }]} />
      </LinearGradient>
      {/* Dentro del Modal: en iOS un Modal solo se abre encima de otro si va dentro. */}
      <NewCardShareModal visible={sharing} onClose={() => setSharing(false)} theme={theme} card={item.card} player={player || {}} look={look} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, overflow: 'hidden' },
  header: { height: 80, justifyContent: 'center', marginBottom: 20, alignSelf: 'stretch', alignItems: 'center' },
  heading: { color: '#fff', fontSize: 24, fontWeight: '900', textAlign: 'center' },
  title: { fontSize: 30, fontWeight: '900', textAlign: 'center' },
  sub: { color: '#d6d7db', fontSize: 14, fontWeight: '800', marginTop: 3 },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  spark: { position: 'absolute', width: 9, height: 9, borderRadius: 5 },
  cut: { position: 'absolute', height: 8, borderRadius: 4, shadowOpacity: 1, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, justifyContent: 'center' },
  cutCore: { height: 3, borderRadius: 2, backgroundColor: '#fff' },
  footer: { height: 170, alignSelf: 'stretch', alignItems: 'center', paddingTop: 24 },
  hint: { color: '#d6d7db', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  via: { color: '#b9bbc1', fontSize: 13, fontWeight: '700', textAlign: 'center', marginBottom: 12 },
  buttons: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  button: { flex: 1, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  secondary: { backgroundColor: '#2a2c32' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  link: { minHeight: 46, paddingHorizontal: 20, justifyContent: 'center', marginTop: 6 },
  linkText: { color: '#d6d7db', fontSize: 15, fontWeight: '800' },
});
