import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ImageBackground, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PHOTO_BLUR } from '../../theme';
import { StackActions, useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';
import { readSplashCard } from '../../utils/splashCard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { avatarSource } from '../../utils/defaultAvatar';
import { isMatchInSede } from '../../utils/matchCityGroups';
import EquippedPlayerCard from '../profile/EquippedPlayerCard';
import WrappedBanner from '../wrapped/WrappedBanner';
import FinDeAnoTeaser from '../profile/FinDeAnoTeaser';
import StoryCircle from './StoryCircle';

// Inicio: saludo con tu carta, botones redondos (Plus, El 8, Wrapped, carta secreta),
// tu próximo partido en grande, partidos con plazas en fotos y tres números tuyos.
// Todo sale de endpoints que ya existen.

const ORANGE = '#FF5A00';
const EASYPASS_LOGO = require('../../../assets/easypass-logo.png');
const COIN = 32;
const MATCH_PHOTOS = [
  require('../../../assets/matches/match-2.jpg'),
  require('../../../assets/matches/match-4.jpg'),
  require('../../../assets/matches/match-5.jpg'),
  require('../../../assets/matches/match-8.jpg'),
  require('../../../assets/matches/match-9.jpg'),
];
// La misma foto que el partido tiene en la lista de partidos
const photoFor = (id) => MATCH_PHOTOS[Math.abs(Number(id) || 0) % MATCH_PHOTOS.length];

const toDate = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};
const listOf = (payload) => (Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : []);
const timeOf = (d) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const dayLabel = (d) => {
  const today = new Date();
  const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1);
  if (d.toDateString() === today.toDateString()) return 'Hoy';
  if (d.toDateString() === tomorrow.toDateString()) return 'Mañana';
  const s = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const shortDay = (d) => {
  const label = dayLabel(d);
  if (label === 'Hoy' || label === 'Mañana') return label;
  const s = d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace('.', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const countdown = (d, now) => {
  const min = Math.round((d - now) / 60000);
  if (min <= 0) return 'Empieza ya';
  if (min < 60) return `Faltan ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Faltan ${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
  const days = Math.round(h / 24);
  return `Faltan ${days} ${days === 1 ? 'día' : 'días'}`;
};
const shirtOf = (t) => {
  const n = String(t || '').toLowerCase();
  if (n.includes('blanc') || n.includes('white')) return 'blanca';
  if (n.includes('negr') || n.includes('black')) return 'negra';
  return null;
};
const spotsLeft = (m) => {
  if (m.spots_remaining != null && Number.isFinite(Number(m.spots_remaining))) return Math.max(0, Number(m.spots_remaining));
  const cap = Number(m.capacity); const taken = Number(m.spots_taken);
  return Number.isFinite(cap) && Number.isFinite(taken) ? Math.max(0, cap - taken) : null;
};
const isFull = (m) => spotsLeft(m) === 0 || Number(m.is_full) === 1 || m.is_full === true;

// Pestañas de la barra de abajo: igual que la barra, vuelve a la pestaña si ya
// está abierta debajo y si no la abre encima (así no se apilan copias).
const TABS = new Set(['Matchs', 'MisPartidos', 'Profile', 'Social']);
function goTo(navigation, name, params) {
  if (!TABS.has(name)) { navigation.navigate(name, params); return; }
  const exists = navigation.getState()?.routes?.some((r) => r.name === name);
  navigation.dispatch(exists ? StackActions.popTo(name) : StackActions.push(name));
}

function useMinuteClock(active) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function publicUrl(url) {
  if (!url || !String(url).startsWith('/')) return url || null;
  return `${String(api?.defaults?.baseURL || '').replace(/\/+$/, '').replace(/\/api$/, '')}${url}`;
}

export default function HomeDashboard({ navigation, isLogged, isFocused, requireAuth, displayName, avatar }) {
  const now = useMinuteClock(isFocused);
  const [open, setOpen] = useState(null);
  const [mine, setMine] = useState(null);
  const [season, setSeason] = useState(null);
  const [credits, setCredits] = useState(null);
  const [card, setCard] = useState(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    const start = new Date();
    // Solo los partidos de tu sede (la que eliges en Partidos).
    Promise.all([api.get('/matches', { params: { only_open: 1 } }), AsyncStorage.getItem('ef_selected_city').catch(() => null)])
      .then(([res, sede]) => {
        const list = listOf(res.data)
          .map((m) => ({ ...m, _d: toDate(m.starts_at) }))
          .filter((m) => m._d && m._d >= start && isMatchInSede(m, sede))
          .sort((a, b) => a._d - b._d);
        if (active) setOpen(list);
      })
      .catch(() => { if (active) setOpen([]); });

    if (!isLogged) {
      setMine(null); setSeason(null); setCredits(null); setCard(null);
      return () => { active = false; };
    }
    readSplashCard().then((data) => { if (active) setCard(data); }).catch(() => {});
    api.get('/me/inscriptions')
      .then((res) => {
        // Como en Mis partidos: inscripciones confirmadas, un partido por fila.
        // Un partido que está jugándose sigue siendo "el próximo" hasta que acaba.
        const byMatch = new Map();
        for (const item of listOf(res.data)) {
          const status = String(item.status || '').toLowerCase();
          if (status && status !== 'confirmed' && status !== 'confirmado') continue;
          const d = toDate(item.starts_at);
          if (!d || d.getTime() + (Number(item.duration_min) || 60) * 60000 < start.getTime() || byMatch.has(item.match_id)) continue;
          byMatch.set(item.match_id, { id: item.match_id, title: item.title, field: item.field_name, city: item.city, shirt: shirtOf(item.ticket_type), d });
        }
        if (active) setMine([...byMatch.values()].sort((a, b) => a.d - b.d));
      })
      .catch(() => { if (active) setMine([]); });
    api.get('/stats/me/season')
      .then((res) => { if (active) setSeason(res.data?.data || {}); })
      .catch(() => { if (active) setSeason({}); });
    api.get('/me/credits')
      .then((res) => {
        const j = res.data || {};
        const balances = Array.isArray(j.easyPassBalances) ? j.easyPassBalances : [];
        if (active) setCredits({ total: Number(j.easyPassBalance ?? j.credits ?? 0) || 0, balances });
      })
      .catch(() => { if (active) setCredits({ total: 0, balances: [] }); });
    return () => { active = false; };
  }, [isLogged]));

  const myIds = new Set((mine || []).map((m) => String(m.id)));
  const next = mine && mine[0];
  const others = (open || []).filter((m) => !myIds.has(String(m.id)));
  const suggestion = !next ? others.find((m) => !isFull(m)) || null : null;
  const carousel = others.filter((m) => m !== suggestion).slice(0, 8);
  const openMatch = (id) => (isLogged ? navigation.navigate('Match', { matchId: id }) : requireAuth('Matchs'));

  return (
    <View style={styles.wrap}>
      {isLogged ? (
        <TouchableOpacity activeOpacity={0.9} onPress={() => goTo(navigation, 'Profile')} style={styles.hello} accessibilityRole="button" accessibilityLabel="Ver mi perfil y mi carta">
          {card?.card ? (
            <View style={styles.cardSlot} pointerEvents="none">
              <EquippedPlayerCard equippedKey={card.equippedKey} card={card.card} name={card.name} nickname={card.nickname} avatarUrl={publicUrl(avatar) || card.avatarUrl} shirtNumber={card.shirtNumber} width={66} animated={false} compact />
            </View>
          ) : (
            <Image source={avatarSource(publicUrl(avatar))} style={styles.helloAvatar} />
          )}
          <View style={styles.helloText}>
            <Text style={styles.helloName} numberOfLines={1}>Hola, {displayName || 'jugador'}</Text>
            <Text style={styles.helloSub} numberOfLines={1}>
              {card?.card && !card.card.provisional && card.card.overall ? `Tu media: ${card.card.overall} · ` : ''}
              <Text style={styles.helloLink}>Ver mi carta</Text>
            </Text>
          </View>
        </TouchableOpacity>
      ) : null}

      {isLogged ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stories} style={styles.storiesScroll}>
          <StoryCircle icon="diamond" label="Plus" ring="#D9DFE8" fill="#D9DFE8" iconColor="#1d2129" accessibilityLabel="EasyFutbol Plus y sorteo mensual" onPress={() => navigation.navigate('Plus')} />
          <StoryCircle icon="people" label="El 8" ring={ORANGE} accessibilityLabel="El 8 de la semana" onPress={() => navigation.navigate('WeeklyLineupVote')} />
          <WrappedBanner navigation={navigation} enabled={isLogged} circle />
          <FinDeAnoTeaser enabled={isLogged} active={isFocused} name={displayName} avatarUrl={publicUrl(avatar)} circle />
        </ScrollView>
      ) : null}

      {/* Tu próximo partido (o el siguiente con plazas si no tienes ninguno) */}
      {open === null || (isLogged && mine === null) ? (
        <View style={[styles.hero, styles.heroLoading]}><ActivityIndicator color={ORANGE} /></View>
      ) : next ? (
        <Hero
          photo={photoFor(next.id)}
          eyebrow="TU PRÓXIMO PARTIDO"
          when={`${dayLabel(next.d)} · ${timeOf(next.d)}`}
          place={[next.title, next.field].filter(Boolean).join(' · ')}
          chips={[
            { icon: 'time-outline', text: countdown(next.d, now) },
            next.shirt ? { icon: 'shirt-outline', text: `Camiseta ${next.shirt}` } : null,
          ]}
          cta="Ver partido"
          onPress={() => navigation.navigate('Match', { matchId: next.id })}
          extra={mine.length > 1 ? { text: `+${mine.length - 1} más`, onPress: () => goTo(navigation, 'MisPartidos') } : null}
        />
      ) : suggestion ? (
        <Hero
          photo={photoFor(suggestion.id)}
          eyebrow={isLogged ? 'AÚN NO TIENES PARTIDO' : 'PRÓXIMO PARTIDO'}
          when={`${dayLabel(suggestion._d)} · ${timeOf(suggestion._d)}`}
          place={[suggestion.title, suggestion.field_name].filter(Boolean).join(' · ')}
          chips={spotsLeft(suggestion) != null ? [{ icon: 'people-outline', text: `${spotsLeft(suggestion)} plazas libres` }] : []}
          cta="Reservar plaza"
          onPress={() => openMatch(suggestion.id)}
        />
      ) : (
        <Hero
          photo={MATCH_PHOTOS[3]}
          eyebrow="PRÓXIMOS PARTIDOS"
          when="Muy pronto"
          place="Estamos preparando los partidos de la semana."
          chips={[]}
          cta="Ver partidos"
          onPress={() => (isLogged ? goTo(navigation, 'Matchs') : requireAuth('Matchs'))}
        />
      )}

      {/* Partidos con plazas */}
      {carousel.length ? (
        <>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Partidos con plazas</Text>
            <TouchableOpacity onPress={() => (isLogged ? goTo(navigation, 'Matchs') : requireAuth('Matchs'))} style={styles.seeAll} accessibilityRole="button" accessibilityLabel="Ver todos los partidos">
              <Text style={styles.seeAllText}>Ver todos</Text>
              <Ionicons name="chevron-forward" size={15} color={ORANGE} />
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel} style={styles.carouselScroll}>
            {carousel.map((m) => {
              const left = spotsLeft(m);
              const full = isFull(m);
              return (
                <TouchableOpacity key={m.id} activeOpacity={0.9} onPress={() => openMatch(m.id)} style={styles.mCard}
                  accessibilityRole="button" accessibilityLabel={`${m.title}, ${shortDay(m._d)} a las ${timeOf(m._d)}${m.field_name ? `, ${m.field_name}` : ''}, ${full ? 'completo' : `${left ?? ''} plazas`}`}>
                  <ImageBackground source={photoFor(m.id)} blurRadius={PHOTO_BLUR} style={styles.mPhoto} imageStyle={styles.mPhotoImg}>
                    <LinearGradient colors={['rgba(8,8,10,0.05)', 'rgba(8,8,10,0.92)']} style={styles.mShade}>
                      <View style={[styles.mSpots, full && styles.mSpotsFull]}>
                        <Text style={[styles.mSpotsText, full && styles.mSpotsTextFull]}>{full ? 'Completo' : left != null ? `${left} ${left === 1 ? 'plaza' : 'plazas'}` : 'Ver'}</Text>
                      </View>
                      <View>
                        <Text style={styles.mWhen}>{shortDay(m._d)} · {timeOf(m._d)}</Text>
                        <Text style={styles.mField} numberOfLines={1}>{m.field_name || m.title}</Text>
                        <Text style={styles.mCity} numberOfLines={1}>{m.title}</Text>
                      </View>
                    </LinearGradient>
                  </ImageBackground>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </>
      ) : null}

      {/* Tus números */}
      {isLogged ? (
        <View style={styles.tiles}>
          <Tile icon="calendar" value={mine ? mine.length : null} label="mis partidos" onPress={() => goTo(navigation, 'MisPartidos')} a11y="Mis partidos" />
          <Tile icon="football" value={season ? Number(season.goals || 0) : null} label={season ? `goles · ${Number(season.mvp_count || 0)} MVP` : 'goles'} onPress={() => navigation.navigate('MySeason')} a11y="Mi temporada" />
          <Tile logo value={credits ? credits.total : null} label="EasyPass" onPress={() => navigation.navigate('EasyPass')} a11y="EasyPass" coin />
        </View>
      ) : null}
    </View>
  );
}

function Hero({ photo, eyebrow, when, place, chips, cta, onPress, extra }) {
  return (
    <TouchableOpacity activeOpacity={0.92} onPress={onPress} style={styles.hero} accessibilityRole="button" accessibilityLabel={`${eyebrow.toLowerCase()}: ${when}. ${place}. ${cta}`}>
      <ImageBackground source={photo} blurRadius={PHOTO_BLUR} style={styles.heroPhoto} imageStyle={styles.heroImg}>
        <LinearGradient colors={['rgba(8,8,10,0.15)', 'rgba(8,8,10,0.55)', 'rgba(8,8,10,0.96)']} locations={[0, 0.4, 1]} style={styles.heroShade}>
          <View style={styles.heroTop}>
            <Text style={styles.heroEyebrow}>{eyebrow}</Text>
            {extra ? (
              <TouchableOpacity onPress={extra.onPress} style={styles.heroExtra} accessibilityRole="button" accessibilityLabel="Ver todos mis partidos">
                <Text style={styles.heroExtraText}>{extra.text}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View>
            <Text style={styles.heroWhen}>{when}</Text>
            <Text style={styles.heroPlace} numberOfLines={1}>{place}</Text>
            <View style={styles.heroBottom}>
              <View style={styles.chips}>
                {chips.filter(Boolean).map((c) => (
                  <View key={c.text} style={styles.chip}>
                    <Ionicons name={c.icon} size={13} color="#fff" />
                    <Text style={styles.chipText}>{c.text}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.cta}>
                <Text style={styles.ctaText}>{cta}</Text>
                <Ionicons name="arrow-forward" size={15} color="#fff" />
              </View>
            </View>
          </View>
        </LinearGradient>
      </ImageBackground>
    </TouchableOpacity>
  );
}

function Tile({ icon, logo, value, label, onPress, a11y, accent, coin }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[styles.tile, accent && styles.tileAccent, coin && styles.tileCoin]} accessibilityRole="button" accessibilityLabel={`${a11y}: ${value ?? ''} ${label}`}>
      {logo ? <View style={styles.coin}><Image source={EASYPASS_LOGO} style={styles.coinImg} /></View> : <Ionicons name={icon} size={18} color={accent ? '#000' : ORANGE} />}
      {value == null ? <ActivityIndicator color={accent ? '#000' : ORANGE} style={styles.tileLoader} /> : <Text style={[styles.tileValue, accent && styles.tileValueAccent, coin && styles.tileValueCoin]}>{value}</Text>}
      <Text style={[styles.tileLabel, accent && styles.tileLabelAccent]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 22 },
  hello: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 6 },
  cardSlot: { width: 66 },
  helloAvatar: { width: 56, height: 56, borderRadius: 28 },
  helloText: { flex: 1 },
  helloName: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  helloSub: { color: '#a1a1aa', fontSize: 14, fontWeight: '700', marginTop: 3 },
  helloLink: { color: ORANGE, fontWeight: '800' },
  storiesScroll: { marginHorizontal: -16, marginTop: 16 },
  stories: { paddingHorizontal: 16, gap: 8 },
  hero: { marginTop: 18, borderRadius: 22, overflow: 'hidden', backgroundColor: '#141416' },
  heroLoading: { height: 230, alignItems: 'center', justifyContent: 'center' },
  heroPhoto: { height: 230 },
  heroImg: { borderRadius: 22 },
  heroShade: { flex: 1, padding: 16, justifyContent: 'space-between' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroEyebrow: { color: '#fff', backgroundColor: ORANGE, alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  heroExtra: { backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 },
  heroExtraText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  heroWhen: { color: '#fff', fontSize: 30, fontWeight: '900', letterSpacing: -0.5 },
  heroPlace: { color: '#d4d4d8', fontSize: 14.5, fontWeight: '700', marginTop: 2 },
  heroBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 12, gap: 8 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 },
  chipText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: ORANGE, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10 },
  ctaText: { color: '#fff', fontSize: 14, fontWeight: '900' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 },
  sectionTitle: { color: '#fff', fontSize: 19, fontWeight: '900' },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4, paddingLeft: 8 },
  seeAllText: { color: ORANGE, fontSize: 13, fontWeight: '800' },
  carouselScroll: { marginHorizontal: -16 },
  carousel: { paddingHorizontal: 16, gap: 10 },
  mCard: { width: 156, borderRadius: 16, overflow: 'hidden', backgroundColor: '#141416' },
  mPhoto: { height: 150 },
  mPhotoImg: { borderRadius: 16 },
  mShade: { flex: 1, padding: 10, justifyContent: 'space-between' },
  mSpots: { alignSelf: 'flex-end', backgroundColor: ORANGE, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3 },
  mSpotsFull: { backgroundColor: 'rgba(30,30,34,0.9)' },
  mSpotsText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  mSpotsTextFull: { color: '#a1a1aa' },
  mWhen: { color: ORANGE, fontSize: 12.5, fontWeight: '900' },
  mField: { color: '#fff', fontSize: 15, fontWeight: '900', marginTop: 1 },
  mCity: { color: '#b4b4bb', fontSize: 11.5, fontWeight: '600', marginTop: 1 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 22 },
  tile: { flex: 1, backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 18, borderWidth: 1, borderColor: '#26262b', padding: 12, minHeight: 112 },
  tileCoin: { borderColor: 'rgba(255,90,0,0.55)' },
  tileAccent: { backgroundColor: ORANGE, borderColor: ORANGE },
  // La moneda ocupa ~74 % de la imagen (el resto es halo negro): se amplía para que llene el círculo
  coin: { width: COIN, height: COIN, borderRadius: COIN / 2, overflow: 'hidden', marginTop: -6, marginLeft: -4, marginBottom: -4 },
  coinImg: { position: 'absolute', width: COIN / 0.74, height: COIN / 0.74, left: -(COIN / 0.74 - COIN) / 2, top: -(COIN / 0.74 - COIN) / 2 },
  tileValueCoin: { color: ORANGE },
  tileLoader: { marginTop: 14, alignSelf: 'flex-start' },
  tileValue: { color: '#fff', fontSize: 34, fontWeight: '900', marginTop: 8, letterSpacing: -1 },
  tileValueAccent: { color: '#000' },
  tileLabel: { color: '#a1a1aa', fontSize: 12, fontWeight: '800' },
  tileLabelAccent: { color: '#1a0a00' },
});
