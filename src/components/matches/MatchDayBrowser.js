import React, { useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Próximos partidos: la sede arriba como pastilla y, debajo, una sola lista por
// días (Hoy, Mañana, Sábado 19…). Cada partido es una fila igual: hora, nombre,
// campo y plazas; los tuyos salen como "Apuntado" y los recomendados con "Para ti".

const ORANGE = '#FF5A00';
const GREEN = '#3ecf6a';
const MAX_DAYS = 21;

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const timeOf = (d) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const toDate = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

function spotsOf(match) {
  const capacity = num(match.capacity);
  const taken = num(match.spots_taken);
  const apiRemaining = num(match.spots_remaining);
  const remaining = Number.isFinite(apiRemaining)
    ? Math.max(0, apiRemaining)
    : Number.isFinite(capacity) && Number.isFinite(taken)
    ? Math.max(0, capacity - taken)
    : null;
  const full = match.is_full === true || Number(match.is_full) === 1 || remaining === 0;
  return { remaining, full };
}

function dayLabel(d) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / 86400000);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  return cap(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
}

// Partidos agrupados por día, de hoy a MAX_DAYS días.
function groupByDay(matches) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const limit = new Date(today); limit.setDate(limit.getDate() + MAX_DAYS);
  const groups = new Map();
  [...matches]
    .map((m) => ({ m, d: toDate(m.starts_at) }))
    .filter(({ d }) => d && d < limit)
    .sort((a, b) => a.d - b.d)
    .forEach(({ m, d }) => {
      const key = dayKey(d);
      if (!groups.has(key)) groups.set(key, { key, label: dayLabel(d), items: [] });
      groups.get(key).items.push({ match: m, date: d });
    });
  return [...groups.values()];
}

function MatchRow({ match, date, recommendation, joined, last, onPress, sedeLabel }) {
  const { remaining, full } = spotsOf(match);
  // La ciudad solo si no es la de la sede elegida (en Asturias hay varias)
  const showCity = match.city && String(match.city).toLowerCase() !== String(sedeLabel || '').toLowerCase();
  const place = [match.field_name, showCity ? match.city : null].filter(Boolean).join(' · ');
  const spotsLabel = full ? 'Completo' : remaining != null ? `${remaining} ${remaining === 1 ? 'plaza' : 'plazas'}` : '';
  return (
    <TouchableOpacity
      style={[styles.row, !last && styles.rowDivider]}
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`${timeOf(date)}. ${match.title}. ${place}. ${joined ? 'Ya estás apuntado' : spotsLabel}`}
      accessibilityHint="Abre el partido"
    >
      <Text style={styles.rowTime} numberOfLines={1}>{timeOf(date)}</Text>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>{match.title}</Text>
        <Text style={styles.rowPlace} numberOfLines={1}>
          {recommendation && !joined ? <Text style={styles.forYou}>Para ti · </Text> : null}
          {place}
        </Text>
      </View>
      {joined ? (
        <View style={styles.joined}>
          <Ionicons name="checkmark-circle" size={14} color={GREEN} />
          <Text style={styles.joinedText}>Apuntado</Text>
        </View>
      ) : (
        <Text style={[styles.spots, full && styles.spotsFull]}>{spotsLabel}</Text>
      )}
    </TouchableOpacity>
  );
}

export default function MatchDayBrowser({
  matches,
  cityLabel,
  onChangeCity,
  cityTabs,
  recommendations,
  recommendationsConfigured,
  joinedIds,
  getImage,
  onOpenMatch,
  onOpenPreferences,
  refreshing,
  onRefresh,
}) {
  const groups = useMemo(() => groupByDay(matches), [matches]);
  const recById = useMemo(() => new Map((recommendations || []).map((r) => [String(r.id), r])), [recommendations]);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ORANGE} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Partidos</Text>
        <TouchableOpacity style={styles.cityChip} onPress={onChangeCity} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`Sede ${cityLabel}. Cambiar sede`}>
          <Ionicons name="location" size={14} color={ORANGE} />
          <Text style={styles.cityText} numberOfLines={1}>{cityLabel}</Text>
          <Ionicons name="chevron-down" size={14} color={ORANGE} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.prefsBtn} onPress={onOpenPreferences} accessibilityRole="button" accessibilityLabel="Cuándo y dónde juegas">
          <Ionicons name="options-outline" size={18} color="#cfcfd4" />
        </TouchableOpacity>
      </View>

      {cityTabs}

      {matches.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="calendar-clear-outline" size={34} color="#6b6b73" />
          <Text style={styles.emptyTitle}>No hay partidos abiertos en {cityLabel}</Text>
          <Text style={styles.emptyText}>Te avisaremos cuando salgan nuevos. Mientras, puedes mirar otra sede.</Text>
          <TouchableOpacity style={styles.emptyBtn} onPress={onChangeCity} activeOpacity={0.85}>
            <Text style={styles.emptyBtnText}>Cambiar sede</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {groups.map((g) => (
            <View key={g.key}>
              <Text style={styles.dayTitle}>
                {g.label}
                <Text style={styles.dayTitleMuted}>  ·  {g.items.length} partido{g.items.length === 1 ? '' : 's'}</Text>
              </Text>
              <View style={styles.group}>
                {g.items.map(({ match, date }, i) => (
                  <MatchRow
                    key={match.id}
                    match={match}
                    date={date}
                    recommendation={recById.get(String(match.id))}
                    joined={joinedIds?.has(String(match.id))}
                    last={i === g.items.length - 1}
                    sedeLabel={cityLabel}
                    onPress={() => onOpenMatch(match)}
                  />
                ))}
              </View>
            </View>
          ))}
        </>
      )}

      {!recommendationsConfigured ? (
        <TouchableOpacity style={styles.setup} onPress={onOpenPreferences} activeOpacity={0.86}>
          <Ionicons name="sparkles" size={18} color={ORANGE} />
          <View style={{ flex: 1 }}>
            <Text style={styles.setupTitle}>Dinos cuándo y dónde juegas</Text>
            <Text style={styles.setupText}>Marcaremos con «Para ti» los partidos que mejor te encajan.</Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={ORANGE} />
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: '#fff', fontSize: 30, fontWeight: '900', flex: 1 },
  cityChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: ORANGE, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, maxWidth: 170, backgroundColor: 'rgba(255,90,0,0.08)' },
  cityText: { color: ORANGE, fontSize: 13, fontWeight: '800', flexShrink: 1 },
  prefsBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  dayTitle: { color: '#fff', fontSize: 17, fontWeight: '900', marginTop: 20, marginBottom: 8 },
  dayTitleMuted: { color: '#9a9aa2', fontSize: 14, fontWeight: '700' },
  group: { borderRadius: 16, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: '#232329', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2e2e35' },
  rowTime: { color: '#fff', fontSize: 16, fontWeight: '900', width: 60, fontVariant: ['tabular-nums'] },
  rowText: { flex: 1 },
  rowTitle: { color: '#fff', fontSize: 15, fontWeight: '800' },
  rowPlace: { color: '#9a9aa2', fontSize: 13, marginTop: 2 },
  forYou: { color: ORANGE, fontWeight: '800' },
  spots: { color: ORANGE, fontSize: 13, fontWeight: '900' },
  spotsFull: { color: '#9a9aa2' },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  joinedText: { color: GREEN, fontSize: 13, fontWeight: '900' },
  empty: { alignItems: 'center', paddingVertical: 50, paddingHorizontal: 20, gap: 8 },
  emptyTitle: { color: '#fff', fontSize: 17, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: '#9a9aa2', fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyBtn: { marginTop: 8, backgroundColor: ORANGE, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 },
  emptyBtnText: { color: '#fff', fontWeight: '900' },
  setup: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,90,0,0.10)', borderWidth: 1, borderColor: 'rgba(255,90,0,0.35)' },
  setupTitle: { color: '#fff', fontSize: 14, fontWeight: '900' },
  setupText: { color: '#9a9aa2', fontSize: 12, marginTop: 2, lineHeight: 17 },
});
