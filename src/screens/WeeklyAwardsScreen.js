import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import ScreenHeader from '../components/ScreenHeader';
import { EmptyState, SocialAvatar } from '../components/social/SocialComponents';
import { AWARD_CATEGORIES } from '../utils/weeklyAwards';

const ORANGE = '#ff5a00';
const GOLD = '#f4c95d';

// Todos los ganadores del gol y la parada de la semana, por semana.
export default function WeeklyAwardsScreen({ navigation }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState('goal');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/weekly-awards');
      setItems(res.data?.items || []);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const weeks = useMemo(() => {
    const groups = [];
    for (const item of (items || []).filter((i) => i.category === category)) {
      const last = groups[groups.length - 1];
      if (last?.week_start === item.week_start) last.items.push(item);
      else groups.push({ week_start: item.week_start, week_label: item.week_label, items: [item] });
    }
    return groups;
  }, [items, category]);

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={ORANGE} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <ScreenHeader
          eyebrow="CADA SEMANA"
          title="Gol y parada"
          description="Los ganadores del mejor gol y la mejor parada de cada semana."
          action={<TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Volver"><Ionicons name="chevron-back" color="#fff" size={21} /></TouchableOpacity>}
        />
        <View style={styles.tabs}>
          {AWARD_CATEGORIES.map((c) => (
            <TouchableOpacity key={c.key} style={[styles.tab, category === c.key && styles.tabOn]} onPress={() => setCategory(c.key)}>
              <Text style={[styles.tabText, category === c.key && styles.tabTextOn]}>{c.emoji} {c.short}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {items === null && !error ? <ActivityIndicator color={ORANGE} style={{ marginTop: 40 }} /> : null}
        {error && items === null ? <EmptyState icon="cloud-offline-outline" title="No se pudo cargar" body="Desliza hacia abajo para reintentar." /> : null}
        {items && !weeks.length ? <EmptyState icon="ribbon-outline" title="Aún no hay ganadores" body="Aquí aparecerán los ganadores de cada semana." /> : null}
        {weeks.map((group) => (
          <View key={group.week_start} style={styles.week}>
            <Text style={styles.weekLabel}>{group.week_label}</Text>
            {group.items.map((item) => (
              <TouchableOpacity key={item.id} style={styles.row} activeOpacity={0.85} onPress={() => navigation.navigate('PlayerSocialProfile', { userId: item.user.id })}>
                <SocialAvatar uri={item.user.avatar_url} name={item.user.name} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>{item.user.name}</Text>
                  {item.location_name ? <Text style={styles.meta}>{item.location_name}</Text> : null}
                </View>
                {item.video_url ? (
                  <TouchableOpacity style={styles.video} onPress={() => Linking.openURL(item.video_url).catch(() => {})} accessibilityLabel="Ver vídeo">
                    <Ionicons name="play" size={16} color="#fff" />
                  </TouchableOpacity>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 120 },
  back: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#202024', alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 13, backgroundColor: '#18181b', borderWidth: 1, borderColor: '#2a2a2f' },
  tabOn: { backgroundColor: ORANGE, borderColor: ORANGE },
  tabText: { color: '#ccc', fontWeight: '900' },
  tabTextOn: { color: '#fff' },
  week: { marginBottom: 14 },
  weekLabel: { color: GOLD, fontSize: 12, fontWeight: '900', letterSpacing: 1, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 16, padding: 11, borderWidth: 1, borderColor: '#26262a', marginBottom: 8 },
  name: { color: '#fff', fontSize: 15, fontWeight: '900' },
  meta: { color: '#8d8d92', fontSize: 12, fontWeight: '600', marginTop: 2 },
  video: { width: 36, height: 36, borderRadius: 12, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' },
});
