import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import { SocialAvatar } from '../components/social/SocialComponents';
import { AWARD_CATEGORIES, addWeeks, playerLocationId, weekLabel, weeksBetween } from '../utils/weeklyAwards';

const ORANGE = '#ff5a00';
const GOLD = '#f4c95d';

// Panel: el admin elige el gol y la parada de cada semana. El premio es nacional
// (un ganador entre todas las sedes); la sede se elige al darlo y decide dónde se
// abona el EasyPass y qué dice el aviso. Las semanas previas a reward_from_week,
// desde abril, se apuntan solo para que salgan en el perfil.
export default function AdminWeeklyAwardsScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [locations, setLocations] = useState([]);
  const [week, setWeek] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      const [awards, locs] = await Promise.all([
        api.get('/admin/weekly-awards'),
        api.get('/easypass/locations').catch(() => null),
      ]);
      setData(awards.data);
      setLocations((current) => locs?.data?.data || current);
      // Por defecto, la última semana ya terminada.
      setWeek((current) => current ?? (addWeeks(awards.data.current_week, -1) >= awards.data.first_week ? addWeeks(awards.data.current_week, -1) : awards.data.current_week));
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudieron cargar los premios');
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Lista por si alguna semana antigua se guardó con un ganador en cada sede.
  const byKey = useMemo(() => {
    const map = new Map();
    for (const item of data?.items || []) {
      const key = `${item.week_start}:${item.category}`;
      map.set(key, [...(map.get(key) || []), item]);
    }
    return map;
  }, [data]);

  const pendingWeeks = useMemo(() => {
    if (!data) return [];
    return weeksBetween(data.first_week, addWeeks(data.current_week, -1))
      .filter((w) => AWARD_CATEGORIES.some((c) => !byKey.has(`${w}:${c.key}`)));
  }, [data, byKey]);

  if (!data) {
    return (
      <View style={styles.page}>
        {error ? <Text style={[styles.error, { margin: 18, marginTop: 40 }]}>{error}</Text> : <ActivityIndicator color={ORANGE} style={{ marginTop: 90 }} />}
      </View>
    );
  }

  const canPrev = week > data.first_week;
  const canNext = week < data.current_week;
  const rewardable = week >= data.reward_from_week;

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={ORANGE} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Gol y parada de la semana</Text>
        <Text style={styles.subtitle}>
          Desde la semana del {weekLabel(data.reward_from_week)}, al ganador se le suma 1 EasyPass en la sede que elijas y le llega un aviso. Hay un ganador por semana entre todas las sedes. Las semanas anteriores se guardan solo para su perfil.
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.weekNav}>
          <TouchableOpacity disabled={!canPrev} onPress={() => setWeek(addWeeks(week, -1))} style={[styles.weekBtn, !canPrev && styles.dim]} accessibilityLabel="Semana anterior">
            <Ionicons name="chevron-back" size={20} color="#fff" />
          </TouchableOpacity>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Text style={styles.weekEyebrow}>{week === data.current_week ? 'ESTA SEMANA' : 'SEMANA'}</Text>
            <Text style={styles.weekText}>{weekLabel(week)}</Text>
            <Text style={[styles.weekMode, { color: rewardable ? '#70c98a' : '#8d8d92' }]}>{rewardable ? 'Con EasyPass y aviso' : 'Histórico · solo perfil'}</Text>
          </View>
          <TouchableOpacity disabled={!canNext} onPress={() => setWeek(addWeeks(week, 1))} style={[styles.weekBtn, !canNext && styles.dim]} accessibilityLabel="Semana siguiente">
            <Ionicons name="chevron-forward" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        {locations.length ? AWARD_CATEGORIES.map((category) => (
          <AwardSlot
            key={`${category.key}:${week}`}
            category={category}
            awards={byKey.get(`${week}:${category.key}`) || []}
            week={week}
            locations={locations}
            rewardable={rewardable}
            onChanged={load}
          />
        )) : <Text style={styles.subtitle}>No se pudieron cargar las sedes. Desliza hacia abajo para reintentar.</Text>}

        {pendingWeeks.length ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>SEMANAS SIN COMPLETAR</Text>
            <Text style={styles.muted}>Toca una para rellenarla.</Text>
            <View style={styles.pendingWrap}>
              {pendingWeeks.map((w) => (
                <TouchableOpacity key={w} style={[styles.pending, w === week && styles.chipOn]} onPress={() => setWeek(w)}>
                  <Text style={[styles.pendingText, w === week && styles.chipTextOn]}>{weekLabel(w)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function AwardSlot({ category, awards, week, locations, rewardable, onChanged }) {
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [locationId, setLocationId] = useState(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [reward, setReward] = useState(rewardable);
  const [saving, setSaving] = useState(false);
  const locationName = locations.find((l) => l.id === locationId)?.name;

  useEffect(() => {
    if (!picking || query.trim().length < 2) { setResults([]); return undefined; }
    let alive = true;
    const timer = setTimeout(() => {
      api.get('/admin/weekly-awards/search-users', { params: { q: query.trim() } })
        .then((res) => { if (alive) setResults(res.data?.data || []); })
        .catch(() => {});
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [picking, query]);

  const reset = () => { setPicking(false); setQuery(''); setResults([]); setSelected(null); setLocationId(null); setVideoUrl(''); setReward(rewardable); };

  // Se propone la sede del jugador, pero manda la que elija el admin.
  const pick = (user) => { setSelected(user); setLocationId(playerLocationId(user, locations)); };

  const save = async () => {
    if (!selected || !locationId) return;
    const submit = async () => {
      try {
        setSaving(true);
        await api.post('/admin/weekly-awards', {
          category: category.key, week_start: week, location_id: locationId, user_id: selected.id,
          video_url: videoUrl.trim() || null, reward: rewardable && reward,
        });
        reset();
        await onChanged();
      } catch (e) {
        Alert.alert(category.title, e?.response?.data?.msg || 'No se pudo guardar');
      } finally {
        setSaving(false);
      }
    };
    if (rewardable && reward) {
      Alert.alert(
        `${category.emoji} ${selected.name}`,
        `Se le sumará 1 EasyPass en ${locationName} y le llegará un aviso. Esto no se deshace al quitar el premio.`,
        [{ text: 'Cancelar', style: 'cancel' }, { text: 'Dar premio', onPress: submit }]
      );
    } else {
      submit();
    }
  };

  const remove = (award) => {
    Alert.alert(
      `Quitar ${category.title.toLowerCase()}`,
      award.rewarded ? `${award.user.name} ya recibió 1 EasyPass y no se le retira. ¿Quitarlo igualmente?` : `¿Quitar a ${award.user.name}?`,
      [{ text: 'Cancelar', style: 'cancel' }, {
        text: 'Quitar', style: 'destructive', onPress: async () => {
          try { await api.delete(`/admin/weekly-awards/${award.id}`); await onChanged(); } catch (e) { Alert.alert(category.title, e?.response?.data?.msg || 'No se pudo quitar'); }
        },
      }]
    );
  };

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{category.emoji}  {category.title.toUpperCase()}</Text>
      {awards.length ? awards.map((award) => (
        <View key={award.id} style={styles.winner}>
          <SocialAvatar uri={award.user.avatar_url} name={award.user.name} size={46} />
          <View style={{ flex: 1 }}>
            <Text style={styles.winnerName}>{award.user.name}</Text>
            <Text style={[styles.muted, award.rewarded && { color: '#70c98a' }]}>{award.location_name ? `${award.location_name} · ` : ''}{award.rewarded ? '1 EasyPass dado · avisado' : 'sin EasyPass'}</Text>
            {award.video_url ? (
              <TouchableOpacity onPress={() => Linking.openURL(award.video_url).catch(() => {})}>
                <Text style={styles.link}>Ver vídeo</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity onPress={() => remove(award)} style={styles.iconBtn} accessibilityLabel="Quitar ganador">
            <Ionicons name="trash-outline" size={18} color="#ef4444" />
          </TouchableOpacity>
        </View>
      )) : !picking ? (
        <TouchableOpacity style={styles.pickBtn} onPress={() => setPicking(true)}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.pickText}>Elegir ganador</Text>
        </TouchableOpacity>
      ) : (
        <View style={{ gap: 10, marginTop: 10 }}>
          {selected ? (
            <View style={styles.winner}>
              <SocialAvatar uri={selected.avatar_url} name={selected.name} size={40} />
              <Text style={[styles.winnerName, { flex: 1 }]}>{selected.name}</Text>
              <TouchableOpacity onPress={() => { setSelected(null); setLocationId(null); }} style={styles.iconBtn}><Ionicons name="close" size={18} color="#aaa" /></TouchableOpacity>
            </View>
          ) : (
            <>
              <TextInput value={query} onChangeText={setQuery} placeholder="Buscar jugador por nombre" placeholderTextColor="#666" style={styles.input} autoFocus autoCorrect={false} />
              {results.map((user) => (
                <TouchableOpacity key={user.id} style={styles.result} onPress={() => pick(user)}>
                  <SocialAvatar uri={user.avatar_url} name={user.name} size={32} />
                  <Text style={styles.resultName}>{user.name}</Text>
                  <Text style={styles.muted}>#{user.id}</Text>
                </TouchableOpacity>
              ))}
            </>
          )}
          {selected ? (
            <View>
              <Text style={styles.winnerName}>Sede</Text>
              <Text style={styles.muted}>{rewardable ? 'Donde se le suma el EasyPass y la que sale en el aviso.' : 'La que saldrá en su perfil.'}</Text>
              <View style={styles.pendingWrap}>
                {locations.map((l) => (
                  <TouchableOpacity key={l.id} style={[styles.chip, l.id === locationId && styles.chipOn]} onPress={() => setLocationId(l.id)} accessibilityRole="button" accessibilityState={{ selected: l.id === locationId }}>
                    <Text style={[styles.chipText, l.id === locationId && styles.chipTextOn]}>{l.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}
          <TextInput value={videoUrl} onChangeText={setVideoUrl} placeholder="Enlace al vídeo (opcional)" placeholderTextColor="#666" style={styles.input} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          {rewardable ? (
            <View style={styles.rewardRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.winnerName}>Dar 1 EasyPass y avisar</Text>
                <Text style={styles.muted}>{locationName ? `En ${locationName}` : 'Elige la sede'}</Text>
              </View>
              <Switch value={reward} onValueChange={setReward} trackColor={{ false: '#34373D', true: '#78520B' }} thumbColor={reward ? ORANGE : '#D7D8DA'} />
            </View>
          ) : <Text style={styles.muted}>Semana histórica: solo aparecerá en su perfil.</Text>}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity style={[styles.ghostBtn, { flex: 1 }]} onPress={reset}><Text style={styles.ghostText}>Cancelar</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.pickBtn, { flex: 1, marginTop: 0 }, (!selected || !locationId || saving) && styles.dim]} disabled={!selected || !locationId || saving} onPress={save}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.pickText}>Guardar</Text>}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 120 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  backText: { color: '#ccc', fontWeight: '700' },
  title: { color: '#fff', fontSize: 26, fontWeight: '900' },
  subtitle: { color: '#9a9aa0', fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 14 },
  error: { color: '#ef4444', fontWeight: '700', marginBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#18181b', borderWidth: 1, borderColor: '#2a2a2f' },
  chipOn: { backgroundColor: ORANGE, borderColor: ORANGE },
  chipText: { color: '#ccc', fontWeight: '800', fontSize: 12 },
  chipTextOn: { color: '#fff' },
  weekNav: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#151517', borderRadius: 18, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#26262a' },
  weekBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#232327', alignItems: 'center', justifyContent: 'center' },
  weekEyebrow: { color: GOLD, fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  weekText: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: 2 },
  weekMode: { fontSize: 11, fontWeight: '800', marginTop: 3 },
  dim: { opacity: 0.35 },
  card: { backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 18, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#26262a' },
  sectionTitle: { color: GOLD, fontSize: 12, fontWeight: '900', letterSpacing: 1.1 },
  winner: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  winnerName: { color: '#fff', fontSize: 15, fontWeight: '900' },
  muted: { color: '#8d8d92', fontSize: 12, fontWeight: '600', marginTop: 2 },
  link: { color: ORANGE, fontWeight: '800', fontSize: 12, marginTop: 4 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#202024', alignItems: 'center', justifyContent: 'center' },
  pickBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: ORANGE, borderRadius: 13, minHeight: 44, marginTop: 12 },
  pickText: { color: '#fff', fontWeight: '900' },
  ghostBtn: { alignItems: 'center', justifyContent: 'center', borderRadius: 13, minHeight: 44, borderWidth: 1, borderColor: '#303035' },
  ghostText: { color: '#ccc', fontWeight: '800' },
  input: { backgroundColor: '#0f0f11', borderWidth: 1, borderColor: '#2a2a2f', borderRadius: 12, color: '#fff', paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  resultName: { color: '#fff', fontWeight: '700', flex: 1 },
  rewardRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#1d1a12', borderRadius: 12, padding: 10 },
  pendingWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  pending: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, backgroundColor: '#202024' },
  pendingText: { color: '#ddd', fontSize: 12, fontWeight: '800' },
});
