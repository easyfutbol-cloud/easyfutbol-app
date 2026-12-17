import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import { SocialAvatar } from '../components/social/SocialComponents';
import WeeklyCard from '../components/profile/WeeklyCard';
import { CARD_BY_KEY } from '../utils/weeklyCards';

const TABS = [
  { key: 'cards', label: 'Por carta' },
  { key: 'wearing', label: 'Quién la lleva' },
  { key: 'recent', label: 'Últimos cambios' },
];
// Datos de muestra para pintar la miniatura de cada diseño.
const SAMPLE = { overall: 80, tier: 'gold', position: 'forward', provisional: false, matches_played: 10 };

const titleOf = (key) => (key ? CARD_BY_KEY[key]?.title || key : 'Clásica');

function when(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function MiniCard({ cardKey }) {
  const theme = CARD_BY_KEY[cardKey];
  if (!theme) return <View style={styles.miniEmpty}><Ionicons name="help" size={16} color="#666" /></View>;
  return <WeeklyCard theme={theme} card={SAMPLE} name="" width={44} animated={false} />;
}

function Stat({ value, label }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// Panel → Cartas puestas: cuántos llevan cada carta, quién lleva cuál y los
// últimos cambios. Al tocar una carta se ve quién la lleva; al tocar a un
// jugador, su perfil.
export default function AdminCardEquipsScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('cards');
  const [filter, setFilter] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/weekly-cards/admin/equips');
      setData(res.data);
      setError(null);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudieron cargar las cartas puestas.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openPlayer = (userId) => navigation.navigate('PlayerSocialProfile', { userId });
  const wearing = useMemo(() => (data?.wearing || []).filter((w) => !filter || w.card_key === filter), [data, filter]);

  const Player = ({ row, children }) => (
    <TouchableOpacity style={styles.row} onPress={() => openPlayer(row.user_id)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Ver perfil de ${row.name}`}>
      <SocialAvatar uri={row.avatar_url} name={row.name} size={34} />
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={1}>{row.name}</Text>
        {children}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} tintColor="#ff5a00" />}
      >
        <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Cartas puestas</Text>
        <Text style={styles.screenSubtitle}>Qué carta lleva cada jugador en su perfil y quién se la ha cambiado.</Text>

        {loading ? <ActivityIndicator size="large" color="#ff5a00" style={{ marginTop: 40 }} /> : null}
        {!loading && error ? <Text style={styles.error}>{error}</Text> : null}

        {!loading && data ? (
          <>
            <View style={styles.stats}>
              <Stat value={data.totals.wearing} label="llevan una carta" />
              <Stat value={data.totals.classic_with_cards} label="tienen cartas pero llevan la clásica" />
              <Stat value={data.has_log ? data.totals.changes_7d : '—'} label="cambios en 7 días" />
            </View>
            {!data.has_log ? (
              <View style={styles.notice}>
                <Ionicons name="information-circle-outline" size={16} color="#9a9ca3" />
                <Text style={styles.noticeText}>Los cambios aún no se apuntan: falta aplicar la migración en el servidor.</Text>
              </View>
            ) : null}

            <View style={styles.tabs}>
              {TABS.map((t) => (
                <TouchableOpacity key={t.key} style={[styles.tab, tab === t.key && styles.tabActive]} onPress={() => setTab(t.key)}>
                  <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {tab === 'cards' ? (
              data.by_card.length ? data.by_card.map((c) => (
                <TouchableOpacity key={c.card_key} style={styles.cardRow} onPress={() => { setFilter(c.card_key); setTab('wearing'); }} activeOpacity={0.8} accessibilityRole="button">
                  <MiniCard cardKey={c.card_key} />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowName} numberOfLines={1}>{titleOf(c.card_key)}</Text>
                    <Text style={styles.meta}>{CARD_BY_KEY[c.card_key]?.dates || ''}</Text>
                  </View>
                  <Text style={styles.count}>{c.players}</Text>
                  <Ionicons name="chevron-forward" size={16} color="#666" />
                </TouchableOpacity>
              )) : <Text style={styles.empty}>Nadie lleva todavía una carta del álbum.</Text>
            ) : null}

            {tab === 'wearing' ? (
              <>
                {filter ? (
                  <TouchableOpacity style={styles.filter} onPress={() => setFilter(null)}>
                    <Text style={styles.filterText}>{titleOf(filter)} · {wearing.length}</Text>
                    <Ionicons name="close" size={14} color="#000" />
                  </TouchableOpacity>
                ) : null}
                {wearing.length ? wearing.map((w) => (
                  <Player key={w.user_id} row={w}>
                    <Text style={styles.meta} numberOfLines={1}>{titleOf(w.card_key)}{w.since ? ` · desde ${when(w.since)}` : ''}</Text>
                  </Player>
                )) : <Text style={styles.empty}>Nadie la lleva.</Text>}
              </>
            ) : null}

            {tab === 'recent' ? (
              data.recent.length ? data.recent.map((r) => (
                <Player key={r.id} row={r}>
                  <Text style={styles.meta} numberOfLines={2}>
                    <Text style={styles.prev}>{titleOf(r.prev_card_key)}</Text> → <Text style={styles.next}>{titleOf(r.card_key)}</Text>
                  </Text>
                  <Text style={styles.time}>{when(r.at)}</Text>
                </Player>
              )) : <Text style={styles.empty}>{data.has_log ? 'Nadie se ha cambiado de carta desde que se apunta.' : 'Los cambios se verán aquí cuando se aplique la migración.'}</Text>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 48 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  backText: { color: '#ccc', fontSize: 13, fontWeight: '700' },
  screenTitle: { color: '#fff', fontSize: 24, fontWeight: '900' },
  screenSubtitle: { color: '#999', fontSize: 13, marginTop: 4, marginBottom: 16 },
  error: { color: '#ff6b6b', marginTop: 20 },
  empty: { color: '#888', marginTop: 24, textAlign: 'center' },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  stat: { flex: 1, backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 14, borderWidth: 1, borderColor: '#262626', padding: 12 },
  statValue: { color: '#ff7a32', fontSize: 22, fontWeight: '900' },
  statLabel: { color: '#aaa', fontSize: 11, fontWeight: '700', marginTop: 2 },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: '#141414', borderRadius: 12, borderWidth: 1, borderColor: '#262626', padding: 12, marginBottom: 12 },
  noticeText: { flex: 1, color: '#bbb', fontSize: 12, lineHeight: 17 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: '#141414', borderWidth: 1, borderColor: '#262626' },
  tabActive: { backgroundColor: '#ff5a00', borderColor: '#ff5a00' },
  tabText: { color: '#ccc', fontSize: 12, fontWeight: '800' },
  tabTextActive: { color: '#000' },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 14, borderWidth: 1, borderColor: '#262626', padding: 10, marginBottom: 8 },
  miniEmpty: { width: 44, height: 64, borderRadius: 8, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' },
  count: { color: '#fff', fontSize: 18, fontWeight: '900', marginRight: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 14, borderWidth: 1, borderColor: '#262626', padding: 10, marginBottom: 8 },
  rowBody: { flex: 1 },
  rowName: { color: '#fff', fontSize: 14, fontWeight: '800' },
  meta: { color: '#999', fontSize: 12, marginTop: 2 },
  prev: { color: '#888' },
  next: { color: '#ff7a32', fontWeight: '800' },
  time: { color: '#666', fontSize: 11, marginTop: 2 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#ff5a00', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 10 },
  filterText: { color: '#000', fontSize: 12, fontWeight: '800' },
});
