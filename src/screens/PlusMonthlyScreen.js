// Pieza del mes del Vestuario Plus: la que está en juego, la colección y, la
// primera vez que se entra tras ganarla, su celebración a pantalla completa.
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Path } from 'react-native-svg';
import { api } from '../api/client';
import { LookAvatar, PlateArt, PlayerPlate } from '../components/plus/look/PlayerLook';
import { SocialAvatar } from '../components/social/SocialComponents';
import { useNativeLegendClock } from '../components/profile/legendMotion';
import { colors, spacing } from '../theme';
import { goBackOrFallback } from '../utils/navigation';
import { capital, daysLeft, monthName, paintFor, pieceName, wearPiece } from '../utils/plusLook';

const KIND = { plate: 'una placa', frame: 'un marco' };
const yearOf = (month) => String(month).slice(0, 4);

/** La pieza con la foto y el nombre de quien mira: la placa entera o el marco en grande. */
function Piece({ piece, look, me, height = 96 }) {
  const worn = wearPiece(look, piece);
  if (piece.kind === 'frame') {
    return (
      <View style={styles.frameHero}>
        <LookAvatar look={worn} size={132} ring={5} animated><SocialAvatar uri={me.avatar_url} name={me.name} size={132} /></LookAvatar>
      </View>
    );
  }
  return <PlayerPlate look={{ ...worn, counter: null }} name={me.name || 'Tu nombre'} avatarUrl={me.avatar_url} height={height} animated />;
}

const RAYS = Array.from({ length: 20 }, (_, i) => {
  const a = (i * Math.PI) / 10;
  return `M${(150 + 78 * Math.cos(a)).toFixed(1)} ${(150 + 78 * Math.sin(a)).toFixed(1)}L${(150 + 146 * Math.cos(a)).toFixed(1)} ${(150 + 146 * Math.sin(a)).toFixed(1)}`;
}).join('');

function Won({ piece, monthNumber, look, me, saving, onWear, onClose }) {
  const paint = paintFor(piece.paint);
  const clock = useNativeLegendClock(true);
  return (
    <View style={styles.screen}>
      <LinearGradient colors={[paint.d, paint.x, '#0a0b0f']} locations={[0, 0.42, 0.85]} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={styles.won}>
        <Text style={styles.wonTitle} accessibilityRole="header">{`¡${pieceName(piece.code)}\nes tuya!`}</Text>
        <View style={styles.wonStage}>
          <Animated.View pointerEvents="none" style={[styles.rays, clock && { transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '36deg'] }) }] }]}>
            <Svg width={286} height={286} viewBox="0 0 300 300"><Path d={RAYS} stroke={paint.m} strokeWidth={8} strokeLinecap="round" opacity={0.35} /></Svg>
          </Animated.View>
          <View style={styles.wonPiece}><Piece piece={piece} look={look} me={me} height={108} /></View>
        </View>
        <Text style={styles.wonText}>{`Has jugado tus 2 partidos de ${monthName(monthNumber)}. Ya la tienes en tu vestuario.`}</Text>
      </ScrollView>
      <View style={styles.footer}>
        <TouchableOpacity style={styles.cta} onPress={onWear} disabled={saving} accessibilityRole="button" accessibilityState={{ disabled: saving, busy: saving }}>
          {saving ? <ActivityIndicator color="#0a0b0f" /> : <Text style={styles.ctaText}>Ponérmela</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={styles.later} onPress={onClose} disabled={saving} accessibilityRole="button"><Text style={styles.laterText}>Ahora no</Text></TouchableOpacity>
      </View>
    </View>
  );
}

const STATE = {
  won: () => ['checkmark', 'Ganada', '#35d07f'],
  current: (item, current) => ['football', `${current.played} de ${current.target} partidos`, '#ff9a62'],
  missed: (item) => ['refresh', `Vuelve en ${yearOf(item.month)}`, '#a3a7b0'],
  upcoming: (item) => ['lock-closed', `En ${monthName(item.month_number)} de ${yearOf(item.month)}`, '#a3a7b0'],
};

function Tile({ item, current, me }) {
  const [icon, label, color] = STATE[item.state](item, current || {});
  const hidden = item.state === 'upcoming';
  const month = capital(monthName(item.month_number));
  const name = hidden ? 'Por descubrir' : pieceName(item.code);
  return (
    <View style={[styles.tile, item.state === 'current' && styles.tileOn]} accessible accessibilityLabel={`${month}, ${name}. ${label}`}>
      <View style={[styles.thumb, item.state === 'missed' && styles.faded]}>
        {hidden ? <Ionicons name="help" size={30} color="#6d727c" />
          : item.kind === 'plate' ? <PlateArt plate={item.code} paint={item.paint} radius={11} style={styles.plateThumb} />
            : <LookAvatar look={{ frame: item.code, paint: item.paint }} size={48} ring={3}><SocialAvatar uri={me.avatar_url} name={me.name} size={48} /></LookAvatar>}
      </View>
      <Text style={styles.tileMonth}>{month}</Text>
      <Text style={styles.tileName} numberOfLines={1}>{name}</Text>
      <View style={styles.tileState}><Ionicons name={icon} size={13} color={color} /><Text style={[styles.tileStateText, { color }]}>{label}</Text></View>
    </View>
  );
}

function Current({ current }) {
  const { played, target, owned } = current;
  const paint = paintFor(current.paint);
  const left = daysLeft(current.ends_on);
  return (
    <View style={styles.card}>
      <View style={styles.cardRow}>
        <Text style={[styles.cardTitle, styles.flex]}>{owned ? 'Ya es tuya' : `Juega ${target} partidos en ${monthName(current.month_number)}`}</Text>
        {owned ? <Ionicons name="checkmark-circle" size={24} color="#35d07f" /> : <Text style={[styles.cardTitle, { color: paint.l }]}>{`${played} de ${target}`}</Text>}
      </View>
      {owned ? <Text style={styles.cardText}>La tienes en tu vestuario para cuando quieras.</Text> : (
        <>
          <View style={styles.bars}>{Array.from({ length: target }, (_, i) => <View key={i} style={[styles.bar, i < played && { backgroundColor: paint.m }]} />)}</View>
          <Text style={styles.cardText}>{left === 1 ? 'Hoy es el último día.' : `Te quedan ${left} días.`} Cuenta cuando se publica el resultado del partido.</Text>
        </>
      )}
    </View>
  );
}

export default function PlusMonthlyScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [me, setMe] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const closed = useRef(null); // pieza cuya celebración ya se cerró en esta visita

  const load = useCallback(async () => {
    setError('');
    try {
      const raw = await AsyncStorage.getItem('user');
      if (raw) setMe(JSON.parse(raw));
    } catch {}
    try {
      const next = (await api.get('/plus/monthly')).data.data;
      setData(next.celebrate?.code === closed.current ? { ...next, celebrate: null } : next);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudo cargar la pieza del mes');
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const back = (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver" style={styles.back} onPress={() => goBackOrFallback(navigation)}>
      <Ionicons name="chevron-back" size={22} color="#fff" />
    </TouchableOpacity>
  );
  const header = <View style={styles.header}>{back}<Text style={styles.heading} accessibilityRole="header">Pieza del mes</Text></View>;

  if (!data) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.loading}>
          {error ? (
            <>
              <Text style={styles.error}>{error}</Text>
              <TouchableOpacity style={styles.retry} onPress={load} accessibilityRole="button"><Text style={styles.retryText}>Reintentar</Text></TouchableOpacity>
            </>
          ) : <ActivityIndicator size="large" color={colors.orange} />}
        </View>
      </View>
    );
  }

  const { current, next, celebrate, collection } = data;

  // Si no se puede avisar al servidor, volverá a salir la próxima vez.
  const closeWon = () => {
    closed.current = celebrate.code;
    api.post('/plus/monthly/seen', { piece: celebrate.code }).catch(() => {});
    setData((old) => ({ ...old, celebrate: null }));
  };
  const wear = async (piece, done) => {
    const set = wearPiece(data.set, piece);
    try {
      setSaving(true);
      await api.put('/plus/locker', { ...set, slot: data.slot });
      setData((old) => ({ ...old, set, look: wearPiece(old.look, piece) }));
      done?.();
    } catch (e) {
      Alert.alert('Pieza del mes', e?.response?.data?.msg || 'No se pudo guardar. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  if (celebrate) {
    return <Won piece={celebrate} monthNumber={celebrate.month} look={data.look} me={me} saving={saving} onWear={() => wear(celebrate, closeWon)} onClose={closeWon} />;
  }

  const paint = paintFor(current?.paint);
  const wearing = current?.owned && data.set[current.kind] === current.code;
  const cta = !data.is_plus ? ['Hazte Plus para ganarla', () => navigation.navigate('Plus')]
    : current?.owned && !wearing ? ['Ponérmela', () => wear(current)]
      : current && !current.owned ? ['Buscar partido', () => navigation.navigate('Matchs')]
        : ['Ir al vestuario', () => navigation.navigate('PlusLocker')];

  return (
    <View style={styles.screen}>
      {header}
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        {current ? (
          <>
            <View style={styles.hero}>
              <LinearGradient colors={[paint.x, paint.d, '#0a0b0f']} locations={[0, 0.7, 1]} style={StyleSheet.absoluteFill} />
              <Text style={[styles.month, { color: paint.l }]}>{capital(monthName(current.month_number))}</Text>
              <Text style={styles.name}>{pieceName(current.code)}</Text>
              <Piece piece={current} look={data.look} me={me} />
              <Text style={styles.heroText}>{`Solo se gana en ${monthName(current.month_number)}, siendo Plus. Una vez tuya no la pierdes: si dejas el Plus, te espera guardada.`}</Text>
            </View>
            <Current current={current} />
          </>
        ) : null}
        {!current || next?.state === 'upcoming' ? (
          next ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{next.state === 'missed' ? `${pieceName(next.code)} vuelve en ${monthName(next.month_number)}` : `${capital(monthName(next.month_number))}, por descubrir`}</Text>
              <Text style={styles.cardText}>{current ? `Será ${KIND[next.kind]}.` : `${next.state === 'missed' ? 'Es' : 'Será'} ${KIND[next.kind]}. Para ganarla: ser Plus y jugar 2 partidos ese mes.`}</Text>
            </View>
          ) : null
        ) : null}
        <View style={styles.collectionHead}>
          <Text style={[styles.section, styles.flex]} accessibilityRole="header">Tu colección</Text>
          <Text style={styles.sectionCount}>{`${collection.filter((item) => item.state === 'won').length} de ${collection.length}`}</Text>
        </View>
        <View style={styles.grid}>{collection.map((item) => <Tile key={item.code} item={item} current={current} me={me} />)}</View>
      </ScrollView>
      <View style={styles.footer}>
        <TouchableOpacity style={styles.cta} onPress={cta[1]} disabled={saving} accessibilityRole="button" accessibilityState={{ disabled: saving, busy: saving }}>
          {saving ? <ActivityIndicator color="#0a0b0f" /> : <Text style={styles.ctaText}>{cta[0]}</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0a0b0f' },
  flex: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing(3) },
  error: { color: '#d9dfe8', fontSize: 15, textAlign: 'center' },
  retry: { marginTop: 16, minHeight: 44, paddingHorizontal: 20, borderRadius: 14, backgroundColor: '#1b1e25', justifyContent: 'center' },
  retryText: { color: '#fff', fontWeight: '800' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing(2), paddingTop: 6, paddingBottom: 10 },
  back: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#191c22', borderWidth: 1, borderColor: '#30343c' },
  heading: { color: '#fff', fontSize: 24, fontWeight: '900' },
  content: { paddingBottom: 24, gap: 14 },
  hero: { paddingHorizontal: spacing(2), paddingTop: 22, paddingBottom: 14 },
  month: { fontSize: 15, fontWeight: '800' },
  name: { color: '#fff', fontSize: 38, fontWeight: '900', letterSpacing: -1, marginBottom: 14 },
  frameHero: { height: 212, alignItems: 'center', justifyContent: 'center' },
  heroText: { color: '#d9dfe8', fontSize: 14, lineHeight: 20, marginTop: 14 },
  card: { marginHorizontal: spacing(2), borderRadius: 20, backgroundColor: '#15171c', padding: 18, gap: 10 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { color: '#fff', fontSize: 17, fontWeight: '900' },
  cardText: { color: '#c3c7cf', fontSize: 14, lineHeight: 20 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 10, borderRadius: 5, backgroundColor: '#2a2e37' },
  collectionHead: { flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: spacing(2), marginTop: 8 },
  section: { color: '#fff', fontSize: 20, fontWeight: '900' },
  sectionCount: { color: '#c3c7cf', fontSize: 15, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: spacing(2) },
  tile: { flexBasis: '47%', flexGrow: 1, maxWidth: '48.7%', borderRadius: 18, backgroundColor: '#15171c', borderWidth: 2, borderColor: '#15171c', padding: 10 },
  tileOn: { borderColor: colors.orange },
  thumb: { height: 78, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  plateThumb: { height: 44, alignSelf: 'stretch' },
  faded: { opacity: 0.35 },
  tileMonth: { color: '#c3c7cf', fontSize: 12, fontWeight: '700' },
  tileName: { color: '#fff', fontSize: 15, fontWeight: '900', marginTop: 1 },
  tileState: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  tileStateText: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  won: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing(2), paddingVertical: 24 },
  wonTitle: { color: '#fff', fontSize: 46, lineHeight: 50, fontWeight: '900', letterSpacing: -1.4, textAlign: 'center' },
  wonStage: { height: 330, justifyContent: 'center' },
  wonPiece: { zIndex: 1 },
  rays: { position: 'absolute', alignSelf: 'center', width: 286, height: 286, top: 22 },
  wonText: { color: '#e4e6ea', fontSize: 17, lineHeight: 25, textAlign: 'center', paddingHorizontal: 12 },
  footer: { paddingHorizontal: spacing(2), paddingTop: 10, paddingBottom: 26 },
  cta: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.orange },
  ctaText: { color: '#0a0b0f', fontSize: 16, fontWeight: '900' },
  later: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  laterText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
