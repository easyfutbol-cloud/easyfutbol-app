import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Pressable, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveSocialAvatarUrl } from '../social/SocialComponents';
import { avatarSource } from '../../utils/defaultAvatar';

// Piezas comunes de los wrapped (el personal y el de la comunidad): pantallas
// tipo historia con barra de progreso, marca EasyFutbol y tonos naranja/negro.

export const SLIDE_MS = 7000;
export const ORANGE = '#ff5a00';
export const LOGO_RATIO = 868 / 544;

// Solo los colores de la marca: naranja y negro. Las pantallas alternan
// fondo naranja (texto blanco) y fondo negro (cifras en naranja).
export const TONES = {
  orange: { colors: ['#FF7A1F', '#FF5A00', '#C24400'], accent: '#fff', logo: require('../../../assets/wrapped/logo-white.png'), soft: 'rgba(0,0,0,.16)', softStrong: 'rgba(0,0,0,.28)' },
  black: { colors: ['#2a1206', '#0d0b0a', '#000000'], accent: ORANGE, logo: require('../../../assets/wrapped/logo-orange.png'), soft: 'rgba(255,255,255,.07)', softStrong: 'rgba(255,90,0,.22)' },
};
const ToneContext = React.createContext(TONES.black);
export const useTone = () => React.useContext(ToneContext);

export const fmt = (value) => Number(value || 0).toLocaleString('es-ES');
export const firstName = (name) => String(name || 'Jugador').trim().split(/\s+/)[0];
export const plural = (n, one, many) => `${fmt(n)} ${Number(n) === 1 ? one : many}`;
export const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '');
export const dateLabel = (value, opts = { day: 'numeric', month: 'long' }) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', ...opts });
};

export function Eyebrow({ children }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}

export function Big({ children, style }) {
  return <Text style={[styles.big, style]} adjustsFontSizeToFit numberOfLines={2}>{children}</Text>;
}

// Cifra gigante: blanca sobre naranja, naranja sobre negro.
export function Huge({ children }) {
  const tone = useTone();
  return <Text style={[styles.huge, { color: tone.accent }]} adjustsFontSizeToFit numberOfLines={1}>{children}</Text>;
}

export function StatRow({ items }) {
  const tone = useTone();
  return (
    <View style={styles.statRow}>
      {items.map((item) => (
        <View key={item.label} style={[styles.statBox, { backgroundColor: tone.soft }]}>
          <Text style={[styles.statValue, { color: tone.accent }]} adjustsFontSizeToFit numberOfLines={1}>{item.display ?? fmt(item.value)}</Text>
          <Text style={styles.statLabel}>{item.label}</Text>
          {item.note ? <Text style={styles.statNote}>{item.note}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/**
 * Lista de jugadores numerada. `unit` = [singular, plural] para `count`;
 * o `label(person)` para un texto propio.
 */
export function PeopleList({ people, unit, label }) {
  const tone = useTone();
  return (
    <View style={styles.people}>
      {people.map((person, index) => (
        <View key={person.user_id} style={[styles.person, { backgroundColor: index === 0 ? tone.softStrong : tone.soft }]}>
          <Text style={[styles.personRank, index === 0 && { color: tone.accent }]}>{index + 1}</Text>
          <Image source={avatarSource(resolveSocialAvatarUrl(person.avatar_url))} style={[styles.personAvatar, index === 0 && { borderColor: tone.accent }]} />
          <Text style={styles.personName} numberOfLines={1}>{person.name}</Text>
          <Text style={styles.personCount}>{label ? label(person) : plural(person.count, unit[0], unit[1])}</Text>
        </View>
      ))}
    </View>
  );
}

export function Avatar({ url, size = 42, style }) {
  return <Image source={avatarSource(resolveSocialAvatarUrl(url))} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#222' }, style]} />;
}

export function MonthBars({ months, best, valueKey = 'matches' }) {
  const tone = useTone();
  const max = Math.max(1, ...months.map((m) => m[valueKey]));
  return (
    <View style={styles.bars}>
      {months.map((m) => {
        const isBest = best && m.month === best.month;
        return (
          <View key={m.month} style={styles.barCol}>
            <Text style={styles.barValue} numberOfLines={1} adjustsFontSizeToFit>{fmt(m[valueKey])}</Text>
            <View style={[styles.bar, { height: 8 + (m[valueKey] / max) * 110, backgroundColor: isBest ? tone.accent : 'rgba(255,255,255,.28)' }]} />
            <Text style={[styles.barLabel, isBest && { color: '#fff' }]}>{m.label.slice(0, 3)}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function Pill({ children }) {
  return <View style={styles.pill}><Text style={styles.pillText}>{children}</Text></View>;
}

export function ShareButton({ label, onPress }) {
  return (
    <TouchableOpacity style={[styles.shareButton, styles.shareButtonDark]} onPress={onPress} accessibilityRole="button">
      <Ionicons name="share-social" size={20} color={ORANGE} />
      <Text style={[styles.shareText, { color: '#fff' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function LinkButton({ label, icon = 'arrow-forward', onPress }) {
  return (
    <TouchableOpacity style={styles.linkButton} onPress={onPress} accessibilityRole="button">
      <Text style={styles.linkText}>{label}</Text>
      <Ionicons name={icon} size={16} color="#fff" />
    </TouchableOpacity>
  );
}

/** Pantalla de carga o error antes de tener los datos. */
export function WrappedLoading({ error, onRetry, onClose, text }) {
  return (
    <View style={[styles.center, { backgroundColor: '#000' }]}>
      <StatusBar barStyle="light-content" />
      {error ? (
        <>
          <Text style={styles.lead}>{error}</Text>
          <TouchableOpacity style={[styles.shareButton, { alignSelf: 'center' }]} onPress={onRetry}>
            <Text style={styles.shareText}>Reintentar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={{ marginTop: 18 }}>
            <Text style={styles.small}>Volver</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Image source={TONES.black.logo} style={[styles.introLogo, { marginBottom: 24 }]} resizeMode="contain" />
          <ActivityIndicator color={ORANGE} size="large" />
          <Text style={[styles.small, { marginTop: 16 }]}>{text}</Text>
        </>
      )}
    </View>
  );
}

/**
 * Reproductor de historias. Cada slide: { key, tone: 'orange'|'black',
 * body, final? }. La última (final) no avanza sola y sus botones quedan
 * por encima de las zonas táctiles.
 */
export function StoryPlayer({ slides, year, onClose, children }) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const paused = useRef(false);
  const elapsed = useRef(0);
  const slide = slides[Math.min(index, slides.length - 1)];

  const go = useCallback((delta) => {
    setIndex((current) => {
      const next = current + delta;
      if (next < 0) return 0;
      if (next >= slides.length) return current;
      return next;
    });
  }, [slides.length]);

  const runProgress = useCallback((from = 0) => {
    if (!slide || slide.final) { progress.setValue(1); return; }
    progress.setValue(from);
    Animated.timing(progress, { toValue: 1, duration: SLIDE_MS * (1 - from), useNativeDriver: false }).start(({ finished }) => {
      if (finished) go(1);
    });
  }, [slide, progress, go]);

  useEffect(() => {
    if (!slide) return undefined;
    elapsed.current = 0;
    paused.current = false;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: true }).start();
    runProgress(0);
    return () => progress.stopAnimation();
  }, [slide, fade, runProgress, progress]);

  const pause = () => {
    paused.current = true;
    progress.stopAnimation((value) => { elapsed.current = value; });
  };
  const resume = () => {
    if (!paused.current) return;
    paused.current = false;
    runProgress(elapsed.current);
  };

  if (!slide) return null;
  const tone = TONES[slide.tone] || TONES.black;

  return (
    <ToneContext.Provider value={tone}>
      <View style={styles.screen}>
        <StatusBar barStyle="light-content" />
        <LinearGradient colors={tone.colors} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
        {/* Marca de agua: el jugador del logo, grande y cortado en la esquina. */}
        <Image source={tone.logo} style={styles.watermark} resizeMode="contain" />

        <View style={[styles.brandHeader, { top: insets.top + 24 }]} pointerEvents="none">
          <Image source={tone.logo} style={styles.brandLogo} resizeMode="contain" />
          <Text style={styles.brandName}>EASYFUTBOL</Text>
          <View style={[styles.brandYear, { borderColor: tone.accent }]}>
            <Text style={[styles.brandYearText, { color: tone.accent }]}>WRAPPED {year}</Text>
          </View>
        </View>

        <View style={[styles.progressRow, { top: insets.top + 8 }]}>
          {slides.map((s, i) => (
            <View key={s.key} style={styles.progressTrack}>
              <Animated.View
                style={[styles.progressFill, {
                  width: i < index ? '100%' : i > index ? '0%' : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                }]}
              />
            </View>
          ))}
        </View>
        <TouchableOpacity style={[styles.close, { top: insets.top + 18 }]} onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar">
          <Ionicons name="close" size={26} color="#fff" />
        </TouchableOpacity>

        {/* En la última pantalla el contenido va por encima de las zonas
            táctiles para que sus botones respondan. */}
        <Animated.View style={[styles.content, { paddingTop: insets.top + 90, paddingBottom: insets.bottom + 40, opacity: fade }, slide.final && { zIndex: 3 }]} pointerEvents="box-none">
          {slide.body}
        </Animated.View>

        {/* Zonas táctiles: izquierda atrás, derecha adelante, mantener pausa. */}
        <View style={[styles.tapZones, { top: insets.top + 64, bottom: 0 }]} pointerEvents="box-none">
          <Pressable style={{ flex: 1 }} onPress={() => go(-1)} onLongPress={pause} onPressOut={resume} delayLongPress={200} accessibilityLabel="Anterior" />
          <Pressable style={{ flex: 2 }} onPress={() => go(1)} onLongPress={pause} onPressOut={resume} delayLongPress={200} accessibilityLabel="Siguiente" />
        </View>

        {children}
      </View>
    </ToneContext.Provider>
  );
}

export const wrappedStyles = StyleSheet.create({
  introLogo: { width: 170, height: 170 / LOGO_RATIO, marginBottom: 22 },
  lead: { color: 'rgba(255,255,255,.88)', fontSize: 19, fontWeight: '700', marginTop: 14, lineHeight: 26 },
  small: { color: 'rgba(255,255,255,.7)', fontSize: 14, fontWeight: '700', marginTop: 18, lineHeight: 20 },
  score: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 22, backgroundColor: 'rgba(0,0,0,.25)', borderRadius: 18, paddingVertical: 14 },
  scoreTeam: { color: 'rgba(255,255,255,.8)', fontWeight: '900', fontSize: 15 },
  scoreValue: { color: '#fff', fontWeight: '900', fontSize: 40 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  tag: { backgroundColor: 'rgba(255,255,255,.18)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  tagGold: { backgroundColor: ORANGE },
  tagText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  finalAvatar: { width: 120, height: 120, borderRadius: 60, borderWidth: 4, borderColor: '#fff', marginVertical: 18, backgroundColor: '#222' },
});

const styles = StyleSheet.create({
  ...wrappedStyles,
  screen: { flex: 1, backgroundColor: '#08090b' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  progressRow: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 4, zIndex: 3 },
  progressTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.3)', overflow: 'hidden' },
  progressFill: { height: 3, backgroundColor: '#fff' },
  close: { position: 'absolute', right: 12, zIndex: 4, padding: 6 },
  watermark: { position: 'absolute', width: 420, height: 420 / LOGO_RATIO, right: -110, bottom: -30, opacity: 0.09 },
  brandHeader: { position: 'absolute', left: 16, right: 60, flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 3 },
  brandLogo: { width: 34, height: 34 / LOGO_RATIO },
  brandName: { color: '#fff', fontSize: 15, fontWeight: '900', letterSpacing: 2.5 },
  brandYear: { marginLeft: 4, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  brandYearText: { fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  content: { flex: 1, paddingHorizontal: 28, justifyContent: 'center' },
  tapZones: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', zIndex: 2 },
  eyebrow: { color: 'rgba(255,255,255,.75)', fontSize: 14, fontWeight: '900', letterSpacing: 2.5, marginBottom: 12 },
  big: { color: '#fff', fontSize: 44, fontWeight: '900' },
  huge: { color: '#fff', fontSize: 120, fontWeight: '900', lineHeight: 128 },
  pill: { alignSelf: 'flex-start', marginTop: 22, backgroundColor: 'rgba(255,255,255,.16)', borderRadius: 30, paddingHorizontal: 16, paddingVertical: 10 },
  pillText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  statRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  statBox: { flex: 1, backgroundColor: 'rgba(255,255,255,.12)', borderRadius: 18, paddingVertical: 18, paddingHorizontal: 6, alignItems: 'center' },
  statValue: { color: '#fff', fontSize: 44, fontWeight: '900' },
  statLabel: { color: 'rgba(255,255,255,.8)', fontSize: 12, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase', marginTop: 2 },
  statNote: { color: 'rgba(255,255,255,.5)', fontSize: 11, fontWeight: '700', marginTop: 2 },
  people: { marginTop: 18, gap: 10 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,.08)', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  personRank: { color: '#fff', fontWeight: '900', fontSize: 18, width: 18, textAlign: 'center' },
  personAvatar: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: 'transparent', backgroundColor: '#222' },
  personName: { flex: 1, color: '#fff', fontSize: 17, fontWeight: '800' },
  personCount: { color: 'rgba(255,255,255,.85)', fontSize: 13, fontWeight: '800' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 30, height: 160 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 6 },
  barValue: { color: 'rgba(255,255,255,.8)', fontSize: 12, fontWeight: '900', marginBottom: 4 },
  barLabel: { color: 'rgba(255,255,255,.6)', fontSize: 11, fontWeight: '900', marginTop: 6, textTransform: 'uppercase' },
  shareButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 30, height: 56, marginTop: 34, paddingHorizontal: 24 },
  shareButtonDark: { backgroundColor: '#000' },
  shareText: { color: '#111', fontWeight: '900', fontSize: 16 },
  linkButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14, paddingVertical: 10 },
  linkText: { color: '#fff', fontWeight: '900', fontSize: 15, textDecorationLine: 'underline' },
});
