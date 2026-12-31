// Adelanto de la carta de Reyes (fechas y reglas en reyesTeaserDates.js): barra
// en Inicio, hueco y aviso en el álbum y, al pulsar, la carta a tamaño grande
// con lo que hay que hacer para conseguirla.
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';
import { POSITION_NAMES } from '../../utils/weeklyCards';
import WeeklyCard from './WeeklyCard';
import { CoverArt } from './ProfileCover';
import { TEASER_CARD, countdownText } from './finDeAnoTeaserDates';
import { POSITION_ORDER, REYES_END, REYES_KEY, REYES_START, REYES_THEME, reyesPhase, reyesStatus } from './reyesTeaserDates';

const GOLD = '#ffd56b';
const ORANGE = '#ff5a00';

/** Hora actual, refrescada cada 30 s mientras `active`. */
function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

const leftText = (phase, now) => (phase === 'soon' ? `empieza en ${countdownText(REYES_START, now)}` : `quedan ${countdownText(REYES_END, now)}`);

/** Barra de una línea. Sin `album` lo pide ella (Inicio). No sale si la carta ya es tuya. */
export default function ReyesTeaser({ active = true, name, avatarUrl, album: givenAlbum, onMatches, onPosition }) {
  const now = useNow(active);
  const phase = reyesPhase(now);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const own = givenAlbum === undefined;
  const wanted = own && active && Boolean(phase) && (open || phase === 'live');
  useEffect(() => {
    if (!wanted) return undefined;
    let alive = true;
    api.get('/weekly-cards/me').then((res) => { if (alive) setLoaded(res.data || null); }).catch(() => {});
    return () => { alive = false; };
  }, [wanted]);
  const status = reyesStatus(own ? loaded : givenAlbum);
  if (!phase || status.earned) return null;
  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85} onPress={() => setOpen(true)} style={styles.slim}
        accessibilityRole="button" accessibilityLabel={`Carta de Reyes, ${leftText(phase, now)}. Ver la carta y cómo conseguirla`}
      >
        <Ionicons name="gift" size={18} color={GOLD} />
        <Text style={styles.slimTitle} numberOfLines={1}>Carta de Reyes</Text>
        <Text style={styles.slimLeft} numberOfLines={1}>{leftText(phase, now)}</Text>
        <Ionicons name="chevron-forward" size={16} color={GOLD} />
      </TouchableOpacity>
      <ReyesTeaserModal visible={open} onClose={() => setOpen(false)} name={name} avatarUrl={avatarUrl} status={status} onMatches={onMatches} onPosition={onPosition} />
    </>
  );
}

/** Dibujo del hueco del álbum mientras no la tienes. */
export function ReyesAlbumSlot({ width, name, avatarUrl }) {
  return (
    <View>
      <View style={{ opacity: 0.6 }}>
        <WeeklyCard theme={REYES_THEME} card={TEASER_CARD} name={name || 'TU NOMBRE'} avatarUrl={avatarUrl} width={width} animated={false} />
      </View>
      <View style={styles.lock}><Ionicons name="lock-closed" size={11} color="#000" /></View>
    </View>
  );
}

function Way({ icon, title, children }) {
  return (
    <View style={styles.way}>
      <View style={styles.wayIcon}><Ionicons name={icon} size={18} color="#000" /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.wayTitle}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

export function ReyesTeaserModal({ visible, onClose, name, avatarUrl, status, onMatches, onPosition }) {
  const { width: screenWidth } = useWindowDimensions();
  const now = useNow(visible);
  const phase = reyesPhase(now) || 'live';
  const { played, position, challenges } = status;
  const go = (action) => () => { onClose(); action(); };
  const coverWidth = Math.min(screenWidth - 48, 380);
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <LinearGradient colors={['#3a2170', '#1a0e38', '#07040f']} style={{ flex: 1 }}>
        <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={12}>
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.eyebrow}>CARTA LEGENDARIA</Text>
          <Text style={styles.title}>Reyes</Text>
          <Text style={styles.dates}>Del lunes 4 al domingo 10 de enero</Text>
          <View style={styles.stage}>
            {visible ? <WeeklyCard theme={REYES_THEME} card={TEASER_CARD} name={name || 'TU NOMBRE'} avatarUrl={avatarUrl} width={Math.min(screenWidth - 150, 220)} animated /> : null}
          </View>
          <Text style={styles.cardHint}>La tuya saldrá con tu media de esa semana</Text>

          <Text style={styles.section}>Cómo conseguirla</Text>
          <Way icon="football" title="Juega 2 partidos esa semana">
            <Text style={styles.wayText}>Entre el 4 y el 10 de enero, los días que quieras.</Text>
            {phase === 'live' ? (
              <View style={styles.progress}>
                {[0, 1].map((i) => <View key={i} style={[styles.dot, i < played && { backgroundColor: ORANGE }]} />)}
                <Text style={styles.progressText}>Llevas {played} de 2</Text>
              </View>
            ) : null}
          </Way>
          <Text style={styles.or}>o bien</Text>
          <Way icon="trophy" title="Juega 1 y cumple el reto de tu posición">
            {POSITION_ORDER.map((key) => {
              const mine = key === position;
              return (
                <View key={key} style={[styles.challenge, mine && styles.challengeMine]} accessible accessibilityLabel={`${POSITION_NAMES[key]}${mine ? ', tu posición' : ''}: ${challenges[key]}`}>
                  <Text style={[styles.challengePos, mine && { color: GOLD }]}>{POSITION_NAMES[key]}{mine ? ' · tu reto' : ''}</Text>
                  <Text style={[styles.challengeText, mine && { color: '#fff' }]}>{challenges[key]}</Text>
                </View>
              );
            })}
            {!position && onPosition ? (
              <TouchableOpacity onPress={go(onPosition)} style={styles.link} accessibilityRole="button">
                <Text style={styles.linkText}>Elige tu posición para tener reto</Text>
                <Ionicons name="chevron-forward" size={14} color={GOLD} />
              </TouchableOpacity>
            ) : null}
          </Way>
          <Text style={styles.note}>Llega sola a tu álbum cuando se registren las estadísticas del partido. Si no la consigues esa semana, se pierde.</Text>

          <Text style={styles.section}>Y con ella, su portada</Text>
          <View style={[styles.cover, { width: coverWidth, height: coverWidth * 9 / 16 }]}>
            {visible ? <CoverArt code={`CARD:${REYES_KEY}`} style={StyleSheet.absoluteFill} /> : null}
          </View>

          {onMatches ? (
            <TouchableOpacity onPress={go(onMatches)} style={styles.primary} accessibilityRole="button">
              <Text style={styles.primaryText}>Ver partidos</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  slim: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, marginTop: 14, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(36,18,77,0.8)', borderWidth: 1, borderColor: 'rgba(255,213,107,.45)' },
  slimTitle: { color: '#fff', fontSize: 15, fontWeight: '900' },
  slimLeft: { flex: 1, color: GOLD, fontSize: 13, fontWeight: '800' },
  lock: { position: 'absolute', top: -3, left: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 54, right: 20, zIndex: 2, width: 40, height: 40, borderRadius: 20, backgroundColor: '#4c3482', alignItems: 'center', justifyContent: 'center' },
  scroll: { marginTop: 58 }, // bajo la hora y la isla del móvil
  content: { alignItems: 'center', paddingTop: 22, paddingBottom: 60, paddingHorizontal: 24 },
  eyebrow: { color: GOLD, fontSize: 12, fontWeight: '900', letterSpacing: 2 },
  title: { color: '#fff', fontSize: 30, fontWeight: '900', marginTop: 2 },
  dates: { color: 'rgba(255,255,255,.85)', fontSize: 15, fontWeight: '700', marginTop: 2 },
  stage: { marginTop: 22, alignItems: 'center' },
  cardHint: { color: 'rgba(255,255,255,.6)', fontSize: 12, marginTop: 12 },
  section: { color: '#fff', fontSize: 19, fontWeight: '900', alignSelf: 'stretch', marginTop: 28, marginBottom: 12 },
  way: { flexDirection: 'row', gap: 12, alignSelf: 'stretch', borderRadius: 16, padding: 14, backgroundColor: 'rgba(255,255,255,.07)', borderWidth: 1, borderColor: 'rgba(255,213,107,.25)' },
  wayIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  wayTitle: { color: '#fff', fontSize: 16, fontWeight: '800', lineHeight: 21, marginTop: 6 },
  wayText: { color: 'rgba(255,255,255,.75)', fontSize: 14, lineHeight: 20, marginTop: 4 },
  or: { color: GOLD, fontSize: 13, fontWeight: '800', marginVertical: 8 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  dot: { width: 22, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,.2)' },
  progressText: { color: 'rgba(255,255,255,.85)', fontSize: 13, fontWeight: '700', marginLeft: 4 },
  challenge: { marginTop: 8, paddingVertical: 2 },
  challengeMine: { backgroundColor: 'rgba(255,213,107,.14)', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, marginLeft: -10 },
  challengePos: { color: 'rgba(255,255,255,.6)', fontSize: 12, fontWeight: '800' },
  challengeText: { color: 'rgba(255,255,255,.85)', fontSize: 14, lineHeight: 19 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 12, minHeight: 32 },
  linkText: { color: GOLD, fontSize: 14, fontWeight: '800' },
  note: { color: 'rgba(255,255,255,.65)', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 14 },
  cover: { borderRadius: 16, overflow: 'hidden' },
  primary: { alignSelf: 'stretch', backgroundColor: ORANGE, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 28 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '900' },
});
