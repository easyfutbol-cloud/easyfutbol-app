import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import ScreenHeader from '../components/ScreenHeader';
import { EmptyState, SocialAvatar } from '../components/social/SocialComponents';
import WeeklyCard from '../components/profile/WeeklyCard';
import { CARD_BY_KEY } from '../utils/weeklyCards';

const hofTheme = (season) => CARD_BY_KEY[`${season}-hall-of-fame`];
const CARD_WIDTH = 150;

const GOLD = '#f4c95d';
const PLATINUM = '#D9DFE8'; // los nombres Plus, como en el resto de la app
const TIER_PREVIEW = 8;

const longDate = (value) => new Date(value).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });
// Las fechas sueltas (2026-10-01) se leen a mediodía para no cambiar de día.
const dayDate = (value) => longDate(`${value}T12:00:00Z`);
const shortName = (player) => player.nickname || player.name.split(' ')[0];

// Enlace público: la página puente abre la app aquí (easyfutbol://hall-of-fame).
export const HALL_OF_FAME_URL = 'https://api.easyfutbol.es/hall-of-fame';
const shareHallOfFame = () => Share.share({
  message: `🏆 El Hall of Fame de EasyFutbol: los récords y los jugadores que han hecho historia. ${HALL_OF_FAME_URL}`,
}).catch(() => {});

export default function HallOfFameScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [locationId, setLocationId] = useState(null);
  const [view, setView] = useState('records');
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState([]);
  // Temporada elegida (null = la que está en juego)
  const [season, setSeason] = useState(null);
  const shownSeason = season || data?.season || null;
  const seasons = useRef([]);
  if (data?.seasons) seasons.current = data.seasons;
  const request = useRef(0);
  // Las cartas Hall of Fame ya dadas: se cargan aparte, si fallan no se enseñan y ya
  const [cards, setCards] = useState([]);
  useEffect(() => {
    if (!shownSeason) return undefined;
    let alive = true;
    setCards([]);
    api.get('/hall-of-fame/cards', { params: { season: shownSeason } }).then((res) => { if (alive) setCards(res.data.items || []); }).catch(() => {});
    return () => { alive = false; };
  }, [shownSeason]);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    try {
      const res = await api.get('/hall-of-fame', { params: { ...(locationId && { location_id: locationId }), ...(season && { season }) } });
      if (current !== request.current) return;
      setData(res.data);
      setLocations(res.data.locations || []);
      setError(null);
    } catch (e) {
      if (current !== request.current) return;
      setData(null);
      setError(e.response?.data?.msg || 'No se pudo cargar el Hall of Fame');
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [locationId, season]);
  useEffect(() => { load(); }, [load]);

  const openPlayer = (id) => id && navigation.navigate('PlayerSocialProfile', { userId: id });

  return (
    <View style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={load} tintColor="#ff5a00" />}
      >
        <ScreenHeader
          eyebrow="LEYENDAS"
          title="Hall of Fame"
          description="Los récords de EasyFutbol y los jugadores que han hecho historia."
          action={(
            <TouchableOpacity style={styles.shareButton} onPress={shareHallOfFame} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Compartir el Hall of Fame">
              <Ionicons name="share-social-outline" size={18} color="#f3d98b" />
            </TouchableOpacity>
          )}
        />

        <TouchableOpacity style={styles.awardsLink} activeOpacity={0.85} onPress={() => navigation.navigate('WeeklyAwards')} accessibilityRole="button">
          <Text style={styles.awardsLinkText}>⚽ 🧤  Gol y parada de la semana</Text>
          <Ionicons name="chevron-forward" size={17} color="#f4c95d" />
        </TouchableOpacity>

        {seasons.current.length > 1 ? (
          <View style={[styles.switch, { marginBottom: 0 }]}>
            {[...seasons.current].reverse().map((year) => (
              <TouchableOpacity key={year} onPress={() => setSeason(year)} style={[styles.switchItem, shownSeason === year && styles.switchOn]} accessibilityRole="tab" accessibilityState={{ selected: shownSeason === year }}>
                <Text style={[styles.switchText, shownSeason === year && { color: '#fff' }]}>{year}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {cards.length && hofTheme(shownSeason) ? <HallCards cards={cards} season={shownSeason} closed={shownSeason < (data?.current_season || shownSeason)} onOpen={openPlayer} /> : null}

        {locations.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {[{ id: null, name: 'General' }, ...locations].map((item) => (
              <Chip key={String(item.id)} label={item.name} active={locationId === item.id} onPress={() => setLocationId(item.id)} />
            ))}
          </ScrollView>
        ) : null}
        <View style={styles.switch}>
          {[['records', 'Récords'], ['clubs', 'Clubes']].map(([key, label]) => (
            <TouchableOpacity key={key} onPress={() => setView(key)} style={[styles.switchItem, view === key && styles.switchOn]} accessibilityRole="tab" accessibilityState={{ selected: view === key }}>
              <Text style={[styles.switchText, view === key && { color: '#fff' }]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {error && !loading ? (
          <View>
            <EmptyState icon="trophy-outline" title="No disponible" body={error} />
            <TouchableOpacity onPress={load} style={styles.retry} accessibilityRole="button"><Text style={styles.retryText}>Reintentar</Text></TouchableOpacity>
          </View>
        ) : !data ? <ActivityIndicator color="#ff5a00" style={{ marginTop: 50 }} /> : (
          <>
            {view === 'records'
              ? data.records.length
                ? data.records.map((record) => <RecordCard key={record.key} record={record} onOpen={openPlayer} />)
                : <EmptyState icon="trophy-outline" title="Aún no hay récords" body={shownSeason ? `Los récords de ${shownSeason} empiezan de cero: aparecerán con el primer partido del año.` : 'Aparecerán cuando haya partidos con acta.'} />
              : data.clubs.map((club) => <Club key={`${locationId}-${club.key}`} club={club} onOpen={openPlayer} />)}
            <Text style={styles.note}>
              {view === 'clubs' && data.clubs_since
                ? `Los clubes cuentan todos tus partidos desde el ${dayDate(data.clubs_since)}, no se reinician cada año. Las paradas, desde el ${dayDate(data.clubs_saves_since)}.`
                : `Cuentan los partidos jugados en la app desde el ${dayDate(data.since)}${data.season < data.current_season ? ` hasta el 31 dic ${data.season}` : ''}.${data.saves_since !== data.since ? ` Las paradas, desde el ${dayDate(data.saves_since)}.` : ''} Igualar un récord no lo quita: hay que superarlo.`}
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

export function HallCards({ cards, season = 2026, closed = false, onOpen }) {
  const theme = hofTheme(season);
  return (
    <View style={styles.cardsBlock}>
      <Text style={styles.cardsTitle}>Las cartas del Hall of Fame {season}</Text>
      <Text style={styles.cardsSub}>{season > 2026 && !closed ? 'Es de quien tiene un récord: si te lo superan, la pierdes. Las del 31 de diciembre son para siempre.' : 'Una edición especial para cada jugador con un récord. Son para siempre.'}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.cardsScroll} contentContainerStyle={styles.cardsRow}>
        {cards.map((item) => (
          <TouchableOpacity key={item.user_id} onPress={() => onOpen(item.user_id)} activeOpacity={0.85} style={styles.cardItem}
            accessibilityRole="button" accessibilityLabel={`Carta Hall of Fame de ${item.name}`}>
            <WeeklyCard theme={theme} card={item.card} name={item.name} nickname={item.nickname} avatarUrl={item.avatar_url} width={CARD_WIDTH} animated={false} />
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

function Chip({ label, active, onPress }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.chip, active && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: active }}>
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function RecordCard({ record, onOpen }) {
  return (
    <LinearGradient colors={['rgba(42,32,16,0.6)', 'rgba(20,20,23,0.55)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.record}>
      <View style={styles.recordTop}>
        <Text style={styles.recordTitle}>{record.emoji}  {record.title}</Text>
        <View style={styles.recordValueWrap}>
          <Text style={styles.recordValue}>{record.value}</Text>
          <Text style={styles.recordUnit}>{record.unit}</Text>
        </View>
      </View>
      {record.holders.map((holder, index) => (
        <TouchableOpacity key={holder.id ?? `x${index}`} disabled={!holder.id} onPress={() => onOpen(holder.id)} style={styles.holder} activeOpacity={0.85} accessibilityRole="button">
          <View style={styles.ring}><SocialAvatar uri={holder.avatar_url} name={holder.name} size={44} /></View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[styles.holderName, holder.is_plus && { color: PLATINUM }]}>{holder.name}{holder.is_me ? ' (tú)' : ''}</Text>
            <Text numberOfLines={1} style={styles.holderMeta}>
              {holder.match_title ? `${holder.match_title} · ${longDate(holder.since)}` : `Desde el ${longDate(holder.since)}`}
            </Text>
          </View>
          {holder.id ? <Ionicons name="chevron-forward" size={17} color="#777" /> : null}
        </TouchableOpacity>
      ))}
    </LinearGradient>
  );
}

function Club({ club, onOpen }) {
  const progress = club.me.next ? Math.min(club.me.value / club.me.next, 1) : 1;
  // El primer nivel aún vacío por encima de los que tienen gente queda como meta.
  const firstFilled = club.tiers.findIndex((t) => t.members.length);
  const from = firstFilled < 0 ? club.tiers.length - 1 : Math.max(firstFilled - 1, 0);
  return (
    <View style={styles.club}>
      <Text style={styles.clubTitle}>{club.emoji}  Clubes de {club.title}</Text>
      <View style={styles.bar}><View style={[styles.barFill, { width: `${progress * 100}%` }]} /></View>
      <Text style={styles.clubMe}>
        {club.me.next ? `Llevas ${club.me.value} · te faltan ${club.me.next - club.me.value} para el Club ${club.me.next}` : `Llevas ${club.me.value} · estás en el club más alto`}
      </Text>
      {club.tiers.slice(from).map((tier) => <Tier key={tier.tier} tier={tier} onOpen={onOpen} />)}
    </View>
  );
}

function Tier({ tier, onOpen }) {
  const [open, setOpen] = useState(false);
  const shown = open ? tier.members : tier.members.slice(0, TIER_PREVIEW);
  const hidden = tier.members.length - shown.length;
  return (
    <View style={styles.tier}>
      <View style={styles.tierHead}>
        <Text style={styles.tierName}>Club {tier.tier}</Text>
        <Text style={styles.tierCount}>{tier.members.length ? `${tier.members.length} ${tier.members.length === 1 ? 'jugador' : 'jugadores'}` : 'Nadie todavía'}</Text>
      </View>
      {shown.length ? (
        <View style={styles.members}>
          {shown.map((m) => (
            <TouchableOpacity key={m.id} onPress={() => onOpen(m.id)} style={styles.member} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`${m.name}, desde el ${longDate(m.since)}`}>
              <View style={[styles.memberRing, m.is_me && { borderColor: '#ff5a00' }]}><SocialAvatar uri={m.avatar_url} name={m.name} size={46} /></View>
              <Text numberOfLines={1} style={[styles.memberName, m.is_plus && { color: PLATINUM }]}>{m.is_me ? 'Tú' : shortName(m)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
      {hidden > 0 || (open && tier.members.length > TIER_PREVIEW) ? (
        <TouchableOpacity onPress={() => setOpen(!open)} accessibilityRole="button"><Text style={styles.more}>{open ? 'Ver menos' : `Ver ${hidden} más`}</Text></TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shareButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(243,217,139,0.12)', borderWidth: 1, borderColor: 'rgba(243,217,139,0.35)' },
  cardsBlock: { marginTop: 18 },
  cardsTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  cardsSub: { color: '#a1a1aa', fontSize: 13, marginTop: 3, marginBottom: -10, lineHeight: 18 },
  cardsScroll: { marginHorizontal: -16 },
  cardsRow: { gap: 10, paddingTop: 22, paddingBottom: 34, paddingHorizontal: 16 },
  cardItem: { width: CARD_WIDTH },
  page: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 120 },
  awardsLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 16, backgroundColor: '#1a160c', borderWidth: 1, borderColor: 'rgba(244,201,93,.4)', marginBottom: 14 },
  awardsLinkText: { color: '#fff', fontSize: 14, fontWeight: '900' },
  chips: { gap: 8, paddingBottom: 12 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: '#17171a', borderWidth: 1, borderColor: '#26262b', justifyContent: 'center' },
  chipOn: { backgroundColor: '#ff5a00', borderColor: '#ff5a00' },
  chipText: { color: '#a5a8ae', fontSize: 12, fontWeight: '900' },
  switch: { flexDirection: 'row', padding: 4, borderRadius: 15, backgroundColor: '#17171a', marginBottom: 14 },
  switchItem: { flex: 1, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  switchOn: { backgroundColor: '#ff5a00' },
  switchText: { color: '#a5a8ae', fontSize: 13, fontWeight: '900' },
  record: { borderRadius: 20, borderWidth: 1, borderColor: 'rgba(244,201,93,.28)', padding: 15, marginBottom: 11 },
  recordTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recordTitle: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '900' },
  recordValueWrap: { alignItems: 'flex-end' },
  recordValue: { color: GOLD, fontSize: 28, fontWeight: '900', lineHeight: 32 },
  recordUnit: { color: '#b9a878', fontSize: 11, fontWeight: '800' },
  holder: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 10 },
  ring: { borderWidth: 2, borderColor: GOLD, borderRadius: 999, padding: 2 },
  holderName: { color: '#fff', fontSize: 15, fontWeight: '900' },
  holderMeta: { color: '#8d9097', fontSize: 11, fontWeight: '700', marginTop: 2 },
  club: { borderRadius: 20, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: '#232327', padding: 15, marginBottom: 12 },
  clubTitle: { color: '#fff', fontSize: 16, fontWeight: '900' },
  bar: { height: 7, borderRadius: 4, backgroundColor: '#29292d', marginTop: 12, overflow: 'hidden' },
  barFill: { height: 7, borderRadius: 4, backgroundColor: '#ff5a00' },
  clubMe: { color: '#a5a8ae', fontSize: 12, fontWeight: '700', marginTop: 7 },
  tier: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#232327' },
  tierHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tierName: { color: GOLD, fontSize: 14, fontWeight: '900' },
  tierCount: { color: '#8d9097', fontSize: 11, fontWeight: '800' },
  members: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginTop: 11 },
  member: { width: '25%', alignItems: 'center' },
  memberRing: { borderWidth: 2, borderColor: 'rgba(244,201,93,.55)', borderRadius: 999, padding: 2 },
  memberName: { color: '#fff', fontSize: 11, fontWeight: '800', marginTop: 5, maxWidth: '92%' },
  more: { color: '#ff8a3d', fontSize: 12, fontWeight: '900', textAlign: 'center', paddingTop: 12 },
  note: { color: '#77777e', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 8 },
  retry: { alignSelf: 'center', backgroundColor: '#ff5a00', borderRadius: 13, paddingHorizontal: 22, paddingVertical: 12 },
  retryText: { color: '#fff', fontWeight: '900' },
});
