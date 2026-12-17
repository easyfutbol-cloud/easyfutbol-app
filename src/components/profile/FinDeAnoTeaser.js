// Adelanto misterioso de la carta de Fin de año 2026 (fechas y trozos en
// finDeAnoTeaserDates.js): una tarjeta en Inicio y, al pulsarla, la pantalla
// completa con la carta tapada (cada dos días se destapa un trozo), la cuenta
// atrás y si ya es tuya. Desde el 20 de diciembre la silueta se gira la
// primera vez que se abre y enseña el diseño.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { api } from '../../api/client';
import WeeklyCard from './WeeklyCard';
import { SHIELD } from './PlayerCard';
import { useReduceMotion } from './legendMotion';
import StoryCircle from '../home/StoryCircle';
import {
  TEASER_CARD, TEASER_PIECES, TEASER_REVEAL_AT, TEASER_THEME, WELCOME_RELEASE_AT, countdownText, nextPiece, teaserPhase, unlockedPieces, welcomeLine,
} from './finDeAnoTeaserDates';

const GOLD = '#ffd56b';
const SEEN_KEY = 'finDeAno.revealSeen';

/** Hora actual que se refresca cada `everyMs` mientras `active`. */
function useNow(everyMs, active = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs, active]);
  return now;
}

/** Bucle 0→1 con driver nativo (no carga JavaScript) mientras `active`. */
function useLoop(wanted, duration = 2400) {
  const value = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReduceMotion();
  const active = wanted && !reduceMotion;
  useEffect(() => {
    if (!active) return undefined;
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }));
    loop.start();
    return () => { loop.stop(); value.setValue(0); };
  }, [active, duration, value]);
  return value;
}

const SPARKS = [[-0.08, 0.12, 14, 0], [1.02, 0.22, 11, 0.3], [-0.02, 0.78, 10, 0.55], [0.96, 0.7, 15, 0.8], [0.5, -0.06, 12, 0.15]];

const holePath = (h) => (h.r
  ? `M${h.cx - h.r} ${h.cy} a${h.r} ${h.r} 0 1 0 ${h.r * 2} 0 a${h.r} ${h.r} 0 1 0 ${-h.r * 2} 0 Z`
  : `M${h.x + 6} ${h.y} H${h.x + h.w - 6} Q${h.x + h.w} ${h.y} ${h.x + h.w} ${h.y + 6} V${h.y + h.h - 6} Q${h.x + h.w} ${h.y + h.h} ${h.x + h.w - 6} ${h.y + h.h} H${h.x + 6} Q${h.x} ${h.y + h.h} ${h.x} ${h.y + h.h - 6} V${h.y + 6} Q${h.x} ${h.y} ${h.x + 6} ${h.y} Z`);

/**
 * La carta tapada: silueta dorada con un "?" y, debajo, la carta de verdad,
 * que asoma por los trozos ya destapados (`holes`, ver TEASER_CLUES).
 */
export function MysteryCard({ width, active = true, sparks = true, holes = [], live = false }) {
  const height = width * 1.45;
  const cover = holes.length ? `${SHIELD} ${holes.map(holePath).join(' ')}` : SHIELD;
  const loop = useLoop(active);
  const glow = loop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.35, 0.85, 0.35] });
  return (
    <View style={{ width, height }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glow, transform: [{ scale: 1.25 }] }]}>
        <Svg width="100%" height="100%" viewBox="0 0 200 290">
          <Defs>
            <RadialGradient id="fdaGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={GOLD} stopOpacity="0.55" />
              <Stop offset="1" stopColor={GOLD} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width="200" height="290" fill="url(#fdaGlow)" />
        </Svg>
      </Animated.View>
      {/* Sin nombre: por los huecos solo asoma el diseño. Quieto, para que cada
          hueco enseñe siempre su trozo (con la carta animada los fuegos solo se
          ven al estallar y el hueco parecía vacío). */}
      {holes.length ? <View style={StyleSheet.absoluteFill}><PreviewCard width={width} name=" " animated={false} /></View> : null}
      <Svg width={width} height={height} viewBox="0 0 200 290" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgGradient id="fdaBody" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#1d1838" />
            <Stop offset="1" stopColor="#05040c" />
          </SvgGradient>
          <RadialGradient id="fdaHalo" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={GOLD} stopOpacity="0.35" />
            <Stop offset="1" stopColor={GOLD} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Path d={cover} fill="url(#fdaBody)" fillRule="evenodd" />
        <Path d={SHIELD} fill="none" stroke={GOLD} strokeWidth="3" />
        {holes.map((h) => <Path key={holePath(h)} d={holePath(h)} fill="none" stroke={GOLD} strokeOpacity="0.8" strokeWidth="1.6" />)}
        <Path d={SHIELD} fill="none" stroke={GOLD} strokeOpacity="0.25" strokeWidth="1" transform="translate(10 10) scale(0.9)" />
        {/* El "?" con su halo, en SVG: la sombra de un Text en iOS se recorta en un recuadro */}
        <Circle cx="100" cy="140" r="64" fill="url(#fdaHalo)" />
        <SvgText x="100" y="182" fontSize="130" fontWeight="900" textAnchor="middle" fill={GOLD}>?</SvgText>
      </Svg>
      {/* Con `live`, cada trozo destapado late con luz dorada y suelta un destello, a su ritmo */}
      {live ? holes.map((h, i) => {
        const phase = (i * 0.19 + 0.05) % 0.8;
        const u = width / 200;
        const right = (h.r ? h.cx + h.r * 0.7 : h.x + h.w) * u;
        const top = (h.r ? h.cy - h.r * 0.7 : h.y) * u;
        const size = Math.max(10, 13 * u);
        return (
          <React.Fragment key={holePath(h)}>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: loop.interpolate({ inputRange: [0, phase, phase + 0.18, 1], outputRange: [0.15, 0.15, 0.75, 0.15] }) }]}>
              <Svg width={width} height={height} viewBox="0 0 200 290">
                <Path d={holePath(h)} fill="url(#fdaHoleGlow)" />
                <Defs>
                  <RadialGradient id="fdaHoleGlow" cx="50%" cy="50%" r="60%">
                    <Stop offset="0" stopColor="#fff3c4" stopOpacity="0" />
                    <Stop offset="0.7" stopColor={GOLD} stopOpacity="0.15" />
                    <Stop offset="1" stopColor={GOLD} stopOpacity="0.6" />
                  </RadialGradient>
                </Defs>
                <Path d={holePath(h)} fill="none" stroke="#fff3c4" strokeWidth="2.2" />
              </Svg>
            </Animated.View>
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute', left: right - size / 2, top: top - size / 2,
                opacity: loop.interpolate({ inputRange: [0, phase + 0.05, phase + 0.15, phase + 0.27, 1], outputRange: [0, 0, 1, 0, 0] }),
                transform: [{ scale: loop.interpolate({ inputRange: [0, phase + 0.05, phase + 0.15, phase + 0.27, 1], outputRange: [0.4, 0.4, 1.15, 0.4, 0.4] }) }],
              }}
            >
              <Ionicons name="sparkles" size={size} color="#fff3c4" />
            </Animated.View>
          </React.Fragment>
        );
      }) : null}
      {sparks ? SPARKS.map(([x, y, size, phase]) => (
        <Animated.View
          key={`${x}${y}`}
          pointerEvents="none"
          style={{
            position: 'absolute', left: x * width - size / 2, top: y * height - size / 2,
            opacity: loop.interpolate({ inputRange: [0, phase * 0.8, phase * 0.8 + 0.1, phase * 0.8 + 0.2, 1], outputRange: [0.15, 0.15, 1, 0.15, 0.15] }),
          }}
        >
          <Ionicons name="sparkles" size={size * (width / 120)} color={GOLD} />
        </Animated.View>
      )) : null}
    </View>
  );
}

function PreviewCard({ width, name, avatarUrl, animated }) {
  return <WeeklyCard theme={TEASER_THEME} card={TEASER_CARD} name={name || 'TU NOMBRE'} avatarUrl={avatarUrl} width={width} animated={animated} />;
}

/** Si ya tiene ganada la carta (backend: album.welcome). `override` para vistas previas. */
function useWelcome(enabled, override) {
  const [welcome, setWelcome] = useState(override ?? null);
  useEffect(() => {
    if (override !== undefined || !enabled) return undefined;
    let alive = true;
    api.get('/weekly-cards/me').then((res) => { if (alive) setWelcome(res.data?.welcome || null); }).catch(() => {});
    return () => { alive = false; };
  }, [enabled, override]);
  return override !== undefined ? override : welcome;
}

/**
 * Con `compactAfterFirst`, la tarjeta grande sale solo la primera vez que se
 * abre Inicio en cada fase (silueta / diseño); luego queda un botón pequeño.
 */
function useFirstTime(enabled, phase) {
  const [first, setFirst] = useState(null); // null = aún leyendo
  useEffect(() => {
    if (!enabled || !phase) return undefined;
    let alive = true;
    const key = `finDeAno.homeBanner.${phase}`;
    AsyncStorage.getItem(key).then((seen) => {
      if (!alive) return;
      setFirst(!seen);
      if (!seen) AsyncStorage.setItem(key, '1').catch(() => {});
    }).catch(() => { if (alive) setFirst(false); });
    return () => { alive = false; };
  }, [enabled, phase]);
  return first;
}

/** "8d", "5h" o "12m": lo que queda, en corto, para el botón. */
function shortLeft(target, now) {
  const minutes = Math.max(0, Math.floor((target - now) / 60000));
  if (minutes >= 1440) return `${Math.floor(minutes / 1440)}d`;
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h`;
  return `${minutes}m`;
}

/** Tarjeta de Inicio. No sale una vez repartida la carta. */
export default function FinDeAnoTeaser({ enabled = true, active = true, name, avatarUrl, welcome: welcomeOverride, compactAfterFirst = false, circle = false, slim = false }) {
  const now = useNow(30000, enabled && active);
  const [open, setOpen] = useState(false);
  const phase = teaserPhase(now);
  const welcome = useWelcome(enabled && Boolean(phase), welcomeOverride);
  const first = useFirstTime(enabled && compactAfterFirst, phase);
  if (!enabled || !phase) return null;
  const mystery = phase === 'mystery';
  const modal = <FinDeAnoTeaserModal visible={open} onClose={() => setOpen(false)} name={name} avatarUrl={avatarUrl} welcome={welcome} />;
  // Círculo de la fila de arriba del Inicio, con lo que falta en la etiqueta
  if (circle) {
    return (
      <>
        <StoryCircle
          icon="sparkles"
          label={mystery ? 'Carta secreta' : 'Fin de año'}
          ring={GOLD}
          fill="#1b1730"
          iconColor={GOLD}
          badge={shortLeft(mystery ? TEASER_REVEAL_AT : WELCOME_RELEASE_AT, now)}
          accessibilityLabel={mystery ? 'Carta secreta: ver la carta tapada y la cuenta atrás' : 'Ver la carta de Fin de año 2026'}
          onPress={() => setOpen(true)}
        />
        {modal}
      </>
    );
  }
  // Barra de una línea del Inicio
  if (slim) {
    return (
      <>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={mystery ? 'Carta secreta: ver la carta tapada y la cuenta atrás' : 'Ver la carta de Fin de año 2026'}
          style={styles.slim}
        >
          <Ionicons name="sparkles" size={18} color={GOLD} />
          <Text style={styles.slimTitle} numberOfLines={1}>{mystery ? 'Carta secreta' : 'Carta de Fin de año'}</Text>
          <Text style={styles.slimLeft} numberOfLines={1}>
            {mystery ? `se revela en ${countdownText(TEASER_REVEAL_AT, now)}` : `llega en ${countdownText(WELCOME_RELEASE_AT, now)}`}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={GOLD} />
        </TouchableOpacity>
        {modal}
      </>
    );
  }
  if (compactAfterFirst && first === null) return null;
  if (compactAfterFirst && !first) {
    return (
      <>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={mystery ? 'Carta secreta: ver la carta tapada y la cuenta atrás' : 'Ver la carta de Fin de año 2026'}
          style={styles.pill}
        >
          <Ionicons name="sparkles" size={16} color={GOLD} />
          <Text style={styles.pillText}>{mystery ? 'Carta secreta' : 'Fin de año 2026'}</Text>
          <Text style={styles.pillLeft}>{shortLeft(mystery ? TEASER_REVEAL_AT : WELCOME_RELEASE_AT, now)}</Text>
        </TouchableOpacity>
        {modal}
      </>
    );
  }
  return (
    <>
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={mystery ? 'Carta secreta: ver la carta tapada y la cuenta atrás' : 'Ver la carta de Fin de año 2026'}
        style={[styles.bannerWrap, compactAfterFirst && styles.bannerInRow]}
      >
        <LinearGradient colors={['#2a2347', '#110e24', '#05040c']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
          <View style={styles.bannerArt}>
            {/* Tan pequeña, sin trozos: los textos de la carta de debajo se saldrían del escudo */}
            {mystery ? <MysteryCard width={58} active={active} sparks={false} /> : <PreviewCard width={58} name={name} avatarUrl={avatarUrl} animated={false} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>{mystery ? 'CARTA SECRETA' : 'NUEVA LEGENDARIA'}</Text>
            <Text style={styles.bannerTitle}>{mystery ? 'Algo brilla el 20 de diciembre' : 'Fin de año 2026'}</Text>
            <Text style={styles.bannerText} numberOfLines={2}>
              {welcomeLine(welcome, true) || (mystery ? 'Se destapa un trozo cada dos días.' : 'Se reparte el 26 de diciembre a quien ha jugado en 2026.')}
            </Text>
            <View style={styles.chip}>
              <Ionicons name={mystery ? 'time-outline' : 'gift-outline'} size={13} color="#000" />
              <Text style={styles.chipText}>
                {mystery ? `Se revela en ${countdownText(TEASER_REVEAL_AT, now)}` : `Llega en ${countdownText(WELCOME_RELEASE_AT, now)}`}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={22} color={GOLD} />
        </LinearGradient>
      </TouchableOpacity>
      {modal}
    </>
  );
}

export function FinDeAnoTeaserModal({ visible, onClose, name, avatarUrl, welcome }) {
  const { width: screenWidth } = useWindowDimensions();
  const now = useNow(1000, visible);
  const phase = teaserPhase(now) || 'preview';
  const mystery = phase === 'mystery';
  const cardWidth = Math.min(screenWidth - 170, 210);
  const flip = useRef(new Animated.Value(1)).current;
  const [flipping, setFlipping] = useState(false);

  // La primera vez que se abre ya revelada, la silueta se gira y aparece la carta.
  useEffect(() => {
    if (!visible || mystery) return undefined;
    let cancelled = false;
    AsyncStorage.getItem(SEEN_KEY).then((seen) => {
      if (cancelled || seen) return;
      setFlipping(true);
      flip.setValue(0);
      Animated.timing(flip, { toValue: 1, duration: 1100, delay: 500, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => {
        if (!cancelled) setFlipping(false);
      });
      AsyncStorage.setItem(SEEN_KEY, '1').catch(() => {});
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [visible, mystery, flip]);

  const pieces = unlockedPieces(now);
  const next = nextPiece(now);
  const personal = welcomeLine(welcome);
  const backScale = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });
  const frontScale = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <LinearGradient colors={['#2a2347', '#110e24', '#05040c']} style={styles.modal}>
        <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={12}>
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
        <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
          <Text style={styles.modalEyebrow}>{mystery ? 'CARTA SECRETA' : 'CARTA LEGENDARIA'}</Text>
          <Text style={styles.modalTitle}>{mystery ? '¿Qué carta será?' : 'Fin de año 2026'}</Text>

          <View style={[styles.stage, { width: cardWidth, height: cardWidth * 1.45 }]}>
            {mystery ? <MysteryCard width={cardWidth} active={visible} holes={pieces.map((p) => p.hole)} live /> : (
              <>
                {flipping ? (
                  <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scaleX: backScale }] }]}>
                    <MysteryCard width={cardWidth} active={visible} sparks={false} holes={TEASER_PIECES.map((p) => p.hole)} />
                  </Animated.View>
                ) : null}
                <Animated.View style={{ transform: [{ scaleX: flipping ? frontScale : 1 }] }}>
                  <PreviewCard width={cardWidth} name={name} avatarUrl={avatarUrl} animated={visible && !flipping} />
                </Animated.View>
              </>
            )}
          </View>

          {mystery ? (
            <View style={styles.pieces}>
              <View style={styles.dots}>
                {TEASER_PIECES.map((piece, i) => <View key={piece.day} style={[styles.dot, i < pieces.length && styles.dotOn]} />)}
              </View>
              <Text style={styles.piecesText}>{next ? `Próximo trozo: ${next.day}` : 'Se destapa entera el 20 de diciembre'}</Text>
            </View>
          ) : null}

          <View style={styles.countBox}>
            <Text style={styles.countLabel}>{mystery ? 'SE REVELA EN' : 'SE REPARTE EN'}</Text>
            <Text style={styles.countValue}>{countdownText(mystery ? TEASER_REVEAL_AT : WELCOME_RELEASE_AT, now, true)}</Text>
            <Text style={styles.countSub}>
              {mystery ? 'El 20 de diciembre, a medianoche.' : 'El 26 de diciembre, con tu media y tus números.'}
            </Text>
          </View>

          {personal ? (
            <View style={[styles.personal, welcome?.eligible && styles.personalOn]}>
              <Ionicons name={welcome?.eligible ? 'checkmark-circle' : 'football-outline'} size={22} color={welcome?.eligible ? '#000' : GOLD} />
              <Text style={[styles.personalText, welcome?.eligible && styles.personalTextOn]}>{personal}</Text>
            </View>
          ) : null}
        </ScrollView>
      </LinearGradient>
    </Modal>
  );
}

/** Hueco de Fin de año en el álbum mientras no se ha repartido. */
export function FinDeAnoAlbumSlot({ width, name, avatarUrl, now = Date.now() }) {
  const phase = teaserPhase(now);
  if (phase === 'mystery') {
    return (
      <View style={styles.center}>
        <MysteryCard width={width} sparks={false} holes={unlockedPieces(now).map((p) => p.hole)} />
        <Text style={styles.slotHint}>Se revela el 20 dic</Text>
      </View>
    );
  }
  if (phase === 'preview') {
    return (
      <View style={styles.center}>
        <View style={{ opacity: 0.6 }}><PreviewCard width={width} name={name} avatarUrl={avatarUrl} animated={false} /></View>
        <Text style={styles.slotHint}>Llega el 26 dic</Text>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  bannerWrap: { marginTop: 14 },
  bannerInRow: { marginTop: 0, flexBasis: '100%' },
  slim: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, marginTop: 14, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(21,17,42,0.75)', borderWidth: 1, borderColor: 'rgba(255,213,107,.45)' },
  slimTitle: { color: '#fff', fontSize: 15, fontWeight: '900' },
  slimLeft: { flex: 1, color: GOLD, fontSize: 13, fontWeight: '800' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: 18, backgroundColor: '#15112a', borderWidth: 1, borderColor: 'rgba(255,213,107,.6)' },
  pillText: { color: '#fff', fontSize: 14, fontWeight: '900' },
  pillLeft: { color: GOLD, fontSize: 13, fontWeight: '900' },
  banner: { borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: 'rgba(255,213,107,.45)' },
  bannerArt: { width: 66, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  eyebrow: { color: GOLD, fontSize: 11, fontWeight: '900', letterSpacing: 1.4 },
  bannerTitle: { color: '#fff', fontSize: 18, fontWeight: '900', marginTop: 2 },
  bannerText: { color: 'rgba(255,255,255,.8)', fontSize: 13, fontWeight: '700', marginTop: 3 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: GOLD, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 8 },
  chipText: { color: '#000', fontSize: 12, fontWeight: '900' },
  modal: { flex: 1 },
  close: { position: 'absolute', top: 54, right: 20, zIndex: 2, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.12)', alignItems: 'center', justifyContent: 'center' },
  modalContent: { alignItems: 'center', paddingTop: 100, paddingBottom: 60, paddingHorizontal: 24 },
  modalEyebrow: { color: GOLD, fontSize: 12, fontWeight: '900', letterSpacing: 2 },
  modalTitle: { color: '#fff', fontSize: 28, fontWeight: '900', marginTop: 4, textAlign: 'center' },
  stage: { marginTop: 34, marginBottom: 30, alignItems: 'center', justifyContent: 'center' },
  countBox: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,.06)', borderRadius: 18, paddingVertical: 14, paddingHorizontal: 18, alignSelf: 'stretch', borderWidth: 1, borderColor: 'rgba(255,213,107,.25)' },
  countLabel: { color: 'rgba(255,255,255,.65)', fontSize: 11, fontWeight: '900', letterSpacing: 1.6 },
  countValue: { color: GOLD, fontSize: 30, fontWeight: '900', marginTop: 4, fontVariant: ['tabular-nums'] },
  countSub: { color: 'rgba(255,255,255,.8)', fontSize: 13, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  pieces: { alignItems: 'center', marginTop: -12, marginBottom: 20, gap: 8 },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: '#5a5480' },
  dotOn: { backgroundColor: GOLD, borderColor: GOLD },
  piecesText: { color: 'rgba(255,255,255,.75)', fontSize: 13, fontWeight: '800' },
  personal: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', marginTop: 14, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 1, borderColor: 'rgba(255,213,107,.45)' },
  personalOn: { backgroundColor: GOLD, borderColor: GOLD },
  personalText: { color: '#fff', fontSize: 15, fontWeight: '800', flex: 1 },
  personalTextOn: { color: '#000' },
  slotHint: { color: GOLD, fontSize: 10, fontWeight: '900', marginTop: 4 },
});
