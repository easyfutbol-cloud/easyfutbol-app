// Tu carta después del partido. Sale tras la tarjeta de estadísticas.
// - Siempre: la carta con tu media y lo que te falta para subir (nunca lo que la baja).
// - Si la media sube: el número cuenta hacia arriba con un "+N".
// - Si subes de rango (bronce → plata → oro → élite) o estrenas media: destello,
//   rayos del color del nuevo rango, chispas y un cartel "¡SUBES A ORO!".
// Los datos vienen de /matches/:id/post-match → card_progress (playerCardService.buildCardProgress).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import PlayerCard from './PlayerCard';
import RatingShareModal from './RatingShareCard';
import { CARD_TIERS, POSITION_SHORT } from '../../utils/profileTheme';
import { useReduceMotion } from './legendMotion';

const TIER_NAMES = { bronze: 'BRONCE', silver: 'PLATA', gold: 'ORO', elite: 'ÉLITE' };
const SPARKS = 14;
const RAYS = 12;

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const run = (animation) => new Promise((resolve) => animation.start(() => resolve()));

/** Qué secuencia toca. Exportado para los tests. */
export function revealKind(progress) {
  if (!progress?.after) return null;
  if (progress.unlocked) return 'unlocked';
  if (progress.tier_up) return 'tier_up';
  if (progress.went_up) return 'up';
  return 'static';
}

/** Lo que se enseña debajo de la carta: solo cosas en positivo. Exportado para los tests. */
export function progressLines(progress) {
  if (!progress?.after) return [];
  if (progress.after.provisional) {
    const left = Math.max(1, Number(progress.matches_to_card) || 1);
    return [{ key: 'provisional', icon: '🔒', text: `Juega ${left} ${left === 1 ? 'partido' : 'partidos'} más para estrenar tu media` }];
  }
  const lines = [];
  if (progress.hint) lines.push({ key: 'hint', icon: '⚡', text: `${progress.hint.text} y subes a ${progress.hint.overall}` });
  if (progress.next_tier) {
    const points = progress.next_tier.points;
    lines.push({ key: 'tier', icon: '🏆', text: `${points === 1 ? 'Te falta 1 punto' : `Te faltan ${points} puntos`} para ${TIER_NAMES[progress.next_tier.tier] || progress.next_tier.label}`, tier: progress.next_tier.tier });
  } else if (progress.after.tier === 'elite') {
    lines.push({ key: 'top', icon: '🔥', text: 'Estás en Élite, lo más alto. ¡A mantenerlo!' });
  }
  if (!lines.length) lines.push({ key: 'keep', icon: '⚽', text: 'Cada partido suma: sigue jugando para subir tu media' });
  return lines;
}

export function Rays({ color, size }) {
  const rays = useMemo(() => Array.from({ length: RAYS }, (_, i) => {
    const a = (i / RAYS) * Math.PI * 2;
    const b = a + Math.PI / RAYS / 1.6;
    const r = 50;
    return `M50 50 L${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)} L${50 + r * Math.cos(b)} ${50 + r * Math.sin(b)} Z`;
  }), []);
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="ray" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity="0.95" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {rays.map((d, i) => <Path key={i} d={d} fill="url(#ray)" />)}
    </Svg>
  );
}

export default function CardProgressReveal({ visible, progress, name, avatarUrl, onClose }) {
  // Con "Reducir movimiento" no giran los rayos de fondo (el resto es una sola vez).
  const reduceMotion = useRef(false);
  reduceMotion.current = useReduceMotion();
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.min(230, screenWidth * 0.58);
  const kind = revealKind(progress);
  const after = progress?.after;
  const startOverall = kind === 'unlocked' ? Math.max(40, (after?.overall || 60) - 12) : progress?.before?.overall;
  const startTier = kind === 'unlocked' ? after?.tier : progress?.before?.tier;

  const [shownOverall, setShownOverall] = useState(startOverall);
  const [shownTier, setShownTier] = useState(startTier);
  const [phase, setPhase] = useState('intro'); // intro → counting → celebrate → done
  const [delta, setDelta] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  const cardScale = useRef(new Animated.Value(0.6)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const numberPop = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const rays = useRef(new Animated.Value(0)).current;
  const raysSpin = useRef(new Animated.Value(0)).current;
  const banner = useRef(new Animated.Value(0)).current;
  const plus = useRef(new Animated.Value(0)).current;
  const sparks = useRef(Array.from({ length: SPARKS }, () => new Animated.Value(0))).current;
  const panel = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || !after) return undefined;
    let cancelled = false;
    const all = [cardScale, cardOpacity, glow, flash, shake, rays, banner, plus, panel, bar, ...sparks];
    cardScale.setValue(0.6); cardOpacity.setValue(0); glow.setValue(0); flash.setValue(0); shake.setValue(0);
    rays.setValue(0); banner.setValue(0); plus.setValue(0); panel.setValue(0); bar.setValue(0);
    sparks.forEach((s) => s.setValue(0));
    setShownOverall(startOverall);
    setShownTier(startTier);
    setPhase('intro');
    setDelta(0);

    const spin = Animated.loop(Animated.timing(raysSpin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));

    const pop = () => Animated.sequence([
      Animated.timing(numberPop, { toValue: 1.35, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(numberPop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
    ]).start();

    const countTo = async (from, to, stepMs) => {
      for (let value = from + 1; value <= to; value += 1) {
        if (cancelled) return;
        // eslint-disable-next-line no-await-in-loop
        await wait(stepMs);
        if (cancelled) return;
        setShownOverall(value);
        setDelta(value - progress.before.overall);
        pop();
      }
    };

    const celebrate = async (newTier) => {
      // Carga: la carta tiembla y brilla cada vez más…
      await run(Animated.parallel([
        Animated.timing(glow, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.sequence(Array.from({ length: 6 }, (_, i) => Animated.timing(shake, { toValue: i % 2 ? -1 : 1, duration: 60 + i * 8, useNativeDriver: true }))),
      ]));
      if (cancelled) return;
      // …destello y cambio de rango justo en el pico.
      await run(Animated.timing(flash, { toValue: 1, duration: 140, useNativeDriver: true }));
      shake.setValue(0);
      setShownTier(newTier);
      setPhase('celebrate');
      if (!reduceMotion.current) spin.start();
      Animated.parallel([
        Animated.timing(flash, { toValue: 0, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(cardScale, { toValue: 1.08, friction: 4, tension: 120, useNativeDriver: true }),
        Animated.timing(rays, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.stagger(25, sparks.map((s) => Animated.timing(s, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true }))),
        Animated.sequence([Animated.delay(150), Animated.spring(banner, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true })]),
      ]).start();
      await wait(900);
      if (cancelled) return;
      Animated.spring(cardScale, { toValue: 1, friction: 6, useNativeDriver: true }).start();
    };

    (async () => {
      await run(Animated.parallel([
        Animated.spring(cardScale, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
        Animated.timing(cardOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
      ]));
      if (cancelled) return;

      if (kind === 'up' || kind === 'tier_up') {
        await wait(450);
        setPhase('counting');
        Animated.timing(plus, { toValue: 1, duration: 300, useNativeDriver: true }).start();
        const steps = after.overall - progress.before.overall;
        await countTo(progress.before.overall, after.overall, Math.max(160, Math.min(420, 1400 / Math.max(1, steps))));
        if (cancelled) return;
        if (kind === 'tier_up') await celebrate(after.tier);
        else await run(Animated.sequence([
          Animated.timing(glow, { toValue: 1, duration: 260, useNativeDriver: true }),
          Animated.timing(glow, { toValue: 0.35, duration: 700, useNativeDriver: true }),
        ]));
      } else if (kind === 'unlocked') {
        await wait(350);
        setPhase('counting');
        await countTo(startOverall, after.overall, 55);
        if (cancelled) return;
        await celebrate(after.tier);
      }
      if (cancelled) return;
      setPhase((current) => (current === 'celebrate' ? current : 'done'));
      Animated.timing(panel, { toValue: 1, duration: 380, useNativeDriver: true }).start();
      Animated.timing(bar, { toValue: Number(progress.point_progress) || 0, duration: 900, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    })();

    return () => {
      cancelled = true;
      spin.stop();
      all.forEach((value) => value.stopAnimation());
    };
    // Solo se reinicia al abrirse con otros datos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, progress]);

  if (!after) return null;
  const tierStyle = CARD_TIERS[shownTier] || CARD_TIERS.bronze;
  const finalTier = CARD_TIERS[after.tier] || CARD_TIERS.bronze;
  const lines = progressLines(progress);
  const shownCard = { ...after, overall: shownOverall, tier: shownTier, provisional: kind === 'unlocked' ? false : after.provisional };
  const raysSize = cardWidth * 2.4;
  const u = cardWidth / 200;
  const celebrating = kind === 'tier_up' || kind === 'unlocked';
  const title = kind === 'unlocked' ? '¡ESTRENAS MEDIA!' : `¡SUBES A ${TIER_NAMES[after.tier]}!`;
  const heading = kind === 'up' || kind === 'tier_up' ? '¡Tu media sube!' : kind === 'unlocked' ? 'Tu carta ya tiene media' : 'Tu carta';
  const showBar = !after.provisional && progress.point_progress !== null && progress.point_progress !== undefined;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Text style={styles.eyebrow} accessibilityRole="header">TRAS EL PARTIDO</Text>
        <Text style={styles.heading}>{heading}</Text>

        <View style={[styles.stage, { height: cardWidth * 1.45 + 30 }]}>
          {celebrating ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.rays, {
                width: raysSize, height: raysSize, marginLeft: -raysSize / 2, marginTop: -raysSize / 2,
                opacity: rays.interpolate({ inputRange: [0, 1], outputRange: [0, 0.75] }),
                transform: [{ rotate: raysSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }, { scale: rays.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
              }]}
            >
              <Rays color={finalTier.rim[1]} size={raysSize} />
            </Animated.View>
          ) : null}

          <Animated.View pointerEvents="none" style={[styles.glow, { width: cardWidth * 1.3, height: cardWidth * 1.3, marginLeft: -cardWidth * 0.65, marginTop: -cardWidth * 0.65, backgroundColor: tierStyle.glow, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.15] }) }] }]} />

          {celebrating ? sparks.map((spark, i) => {
            const angle = (i / SPARKS) * Math.PI * 2;
            const distance = cardWidth * (0.85 + (i % 3) * 0.18);
            return (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={[styles.spark, {
                  backgroundColor: i % 3 === 0 ? '#ffffff' : finalTier.rim[(i % 2) + 1],
                  opacity: spark.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [
                    { translateX: spark.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * distance] }) },
                    { translateY: spark.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * distance] }) },
                    { scale: spark.interpolate({ inputRange: [0, 1], outputRange: [1.4, 0.3] }) },
                  ],
                }]}
              />
            );
          }) : null}

          <Animated.View
            style={{
              opacity: cardOpacity,
              transform: [
                { scale: cardScale },
                { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] }) },
                { rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-2deg', '2deg'] }) },
              ],
            }}
            accessible
            accessibilityLabel={after.provisional ? 'Tu carta, todavía sin media' : `Tu carta: media ${after.overall}, nivel ${TIER_NAMES[after.tier]}`}
          >
            <PlayerCard card={shownCard} name={name} avatarUrl={avatarUrl} width={cardWidth} hideOverall={!after.provisional} />
            {/* La media que cuenta y "salta", en el mismo sitio y con la misma maqueta que la de la carta */}
            {!after.provisional ? (
              <Animated.View pointerEvents="none" style={[styles.numberPop, { left: 24 * u, top: 34 * u, transform: [{ scale: numberPop }] }]}>
                <Text style={[styles.numberPopText, { fontSize: 46 * u, lineHeight: 50 * u, textShadowColor: tierStyle.glow }]}>{shownOverall}</Text>
                <Text style={[styles.positionGhost, { fontSize: 16 * u }]}>{POSITION_SHORT[after.position] || 'JUG'}</Text>
              </Animated.View>
            ) : null}
          </Animated.View>

          {delta > 0 ? (
            <Animated.View style={[styles.plus, { opacity: plus, transform: [{ translateY: plus.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
              <Text style={styles.plusText}>{`+${delta}`}</Text>
            </Animated.View>
          ) : null}

          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { opacity: flash }]} />
        </View>

        {celebrating ? (
          <Animated.View style={[styles.banner, { borderColor: finalTier.rim[1], opacity: banner, transform: [{ scale: banner.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) }] }]}>
            <Text style={[styles.bannerText, { color: finalTier.rim[0], textShadowColor: finalTier.glow }]}>{title}</Text>
          </Animated.View>
        ) : null}

        <Animated.View style={[styles.panel, { opacity: panel, transform: [{ translateY: panel.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
          {showBar ? (
            <View style={styles.barBlock}>
              <View style={styles.barHead}>
                <Text style={styles.barLabel}>Hacia el {after.overall + 1}</Text>
                <Text style={styles.barValue}>{Math.round((progress.point_progress || 0) * 100)}%</Text>
              </View>
              <View style={styles.barTrack}>
                <Animated.View style={[styles.barFill, { backgroundColor: finalTier.rim[1], width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
              </View>
            </View>
          ) : null}
          {lines.map((line) => (
            <View key={line.key} style={styles.line}>
              <Text style={styles.lineIcon}>{line.icon}</Text>
              <Text style={[styles.lineText, line.tier && { color: (CARD_TIERS[line.tier] || finalTier).rim[0] }]}>{line.text}</Text>
            </View>
          ))}
        </Animated.View>

        {kind !== 'static' ? (
          <Pressable onPress={() => setShareOpen(true)} style={({ pressed }) => [styles.shareButton, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel="Compartir tu carta en Instagram">
            <Text style={styles.shareButtonText}>📸  Compartir en Instagram</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={onClose} style={({ pressed }) => [kind !== 'static' ? styles.buttonAfterShare : styles.button, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel="Seguir">
          <Text style={styles.buttonText}>Seguir</Text>
        </Pressable>
      </View>
      {/* Dentro del Modal de la carta: en iOS un Modal solo se abre encima de otro si va dentro. */}
      <RatingShareModal visible={shareOpen} onClose={() => setShareOpen(false)} progress={progress} name={name} avatarUrl={avatarUrl} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,5,7,0.96)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  eyebrow: { color: '#ff7a32', fontSize: 11, fontWeight: '900', letterSpacing: 2 },
  heading: { color: '#fff', fontSize: 24, fontWeight: '900', marginTop: 4, marginBottom: 6, textAlign: 'center' },
  stage: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  rays: { position: 'absolute', left: '50%', top: '50%' },
  glow: { position: 'absolute', left: '50%', top: '50%', borderRadius: 999 },
  spark: { position: 'absolute', left: '50%', top: '50%', width: 9, height: 9, borderRadius: 5, marginLeft: -4.5, marginTop: -4.5 },
  numberPop: { position: 'absolute', alignItems: 'center' },
  positionGhost: { opacity: 0, fontWeight: '900', letterSpacing: 1.5 },
  // El margen negativo deja sitio al brillo: sin él, iOS lo recorta en el borde del texto y se ve un recuadro.
  numberPopText: { color: '#fff', fontWeight: '900', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 12, padding: 16, margin: -16 },
  plus: { position: 'absolute', top: 8, right: '14%', backgroundColor: '#1f9d55', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  plusText: { color: '#fff', fontSize: 18, fontWeight: '900' },
  flash: { backgroundColor: '#fff' },
  banner: { marginTop: -4, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 14, borderWidth: 2, backgroundColor: 'rgba(0,0,0,0.6)' },
  bannerText: { fontSize: 24, fontWeight: '900', letterSpacing: 1.5, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 14, padding: 16, margin: -16 },
  panel: { width: '100%', maxWidth: 380, marginTop: 14, backgroundColor: '#121317', borderRadius: 18, borderWidth: 1, borderColor: '#25272e', padding: 14, gap: 10 },
  barBlock: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between' },
  barLabel: { color: '#c9cbd1', fontSize: 12, fontWeight: '800' },
  barValue: { color: '#8f9299', fontSize: 12, fontWeight: '800' },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: '#24262d', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  lineIcon: { fontSize: 15, lineHeight: 20 },
  lineText: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  button: { marginTop: 16, backgroundColor: '#FF5A00', borderRadius: 999, minHeight: 48, paddingHorizontal: 44, justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  shareButton: { marginTop: 16, borderRadius: 999, minHeight: 48, paddingHorizontal: 30, justifyContent: 'center', backgroundColor: '#d62976' },
  shareButtonText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  buttonAfterShare: { marginTop: 10, borderRadius: 999, minHeight: 44, paddingHorizontal: 44, justifyContent: 'center', borderWidth: 1, borderColor: '#3a3c44' },
});
