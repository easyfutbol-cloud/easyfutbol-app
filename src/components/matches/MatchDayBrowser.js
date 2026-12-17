import React, { useEffect, useMemo, useState } from 'react';
import { ImageBackground, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PHOTO_BLUR, PHOTO_BLUR_SMALL } from '../../theme';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

// Próximos partidos (opción A): la sede arriba como pastilla, una fila de días con
// cuántos partidos hay cada uno y, debajo, los partidos del día elegido en tarjetas
// con foto, barra de llenado y plazas que quedan. "Para ti" va dentro de la tarjeta.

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
  const fill = Number.isFinite(capacity) && capacity > 0
    ? Math.min(1, (Number.isFinite(taken) ? taken : capacity - (remaining ?? capacity)) / capacity)
    : null;
  return { remaining, full, fill: full ? 1 : fill };
}

function buildDays(matches) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const counts = new Map();
  let last = today;
  for (const m of matches) {
    const d = toDate(m.starts_at);
    if (!d) continue;
    counts.set(dayKey(d), (counts.get(dayKey(d)) || 0) + 1);
    if (d > last) last = d;
  }
  const span = Math.min(MAX_DAYS, Math.max(7, Math.round((new Date(last).setHours(0, 0, 0, 0) - today) / 86400000) + 1));
  return Array.from({ length: span }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return { key: dayKey(d), date: d, count: counts.get(dayKey(d)) || 0, isToday: i === 0 };
  });
}

function DayChip({ day, active, recommended, onPress }) {
  const empty = day.count === 0;
  const weekday = day.isToday ? 'HOY' : day.date.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '').toUpperCase();
  return (
    <TouchableOpacity
      style={[styles.day, active && styles.dayActive, empty && styles.dayEmpty]}
      onPress={onPress}
      disabled={empty}
      activeOpacity={0.85}
      accessibilityRole="tab"
      accessibilityState={{ selected: active, disabled: empty }}
      accessibilityLabel={`${cap(day.date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}: ${empty ? 'sin partidos' : `${day.count} partido${day.count === 1 ? '' : 's'}`}`}
    >
      <Text style={[styles.dayWeek, active && styles.dayTextActive]}>{weekday}</Text>
      <Text style={[styles.dayNum, active && styles.dayTextActive]}>{day.date.getDate()}</Text>
      <Text style={[styles.dayCount, active && styles.dayTextActive, empty && styles.dayCountEmpty]}>{empty ? '–' : day.count}</Text>
      {recommended && !active ? <View style={styles.dayDot} /> : null}
    </TouchableOpacity>
  );
}

function MatchCard({ match, image, recommendation, joined, onPress }) {
  const d = toDate(match.starts_at);
  const { remaining, full, fill } = spotsOf(match);
  const place = [match.field_name, match.city].filter(Boolean).join(' · ');
  const spotsLabel = full ? 'Completo' : remaining != null ? `Quedan ${remaining}` : 'Reservar';
  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.9}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${match.title}. ${d ? timeOf(d) : ''}. ${place}. ${joined ? 'Ya estás apuntado. ' : ''}${spotsLabel}`}
      accessibilityHint="Abre el partido para reservar"
    >
      <ImageBackground source={image} blurRadius={PHOTO_BLUR} style={styles.cardPhoto} imageStyle={styles.cardPhotoImg}>
        <LinearGradient colors={['rgba(8,10,14,0.05)', 'rgba(8,10,14,0.55)']} style={StyleSheet.absoluteFill} />
        <View style={styles.badges}>
          <View style={styles.timeBadge}><Text style={styles.timeText}>{d ? timeOf(d) : '--:--'}</Text></View>
          {joined ? (
            <View style={[styles.badge, styles.joinedBadge]}>
              <Ionicons name="checkmark-circle" size={12} color={GREEN} />
              <Text style={[styles.badgeText, { color: GREEN }]}>APUNTADO</Text>
            </View>
          ) : recommendation ? (
            <View style={styles.badge}>
              <Ionicons name="sparkles" size={12} color={ORANGE} />
              <Text style={styles.badgeText}>PARA TI · {recommendation.score}%</Text>
            </View>
          ) : null}
        </View>
      </ImageBackground>
      <View style={styles.cardBody}>
        <View style={styles.cardTitleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle} numberOfLines={1}>{match.title}</Text>
            {place ? <Text style={styles.cardMeta} numberOfLines={1}>{place}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={20} color="#6b6b73" />
        </View>
        {recommendation?.reasons?.length && !joined ? (
          <Text style={styles.reasons} numberOfLines={1}>{recommendation.reasons.join(' · ')}</Text>
        ) : null}
        <View style={styles.spotsRow}>
          {fill != null ? (
            <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.round(fill * 100)}%` }, full && styles.barFull]} /></View>
          ) : <View style={{ flex: 1 }} />}
          <Text style={[styles.spots, full && styles.spotsFull]}>{spotsLabel}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function LaterRow({ match, image, joined, onPress }) {
  const d = toDate(match.starts_at);
  const { remaining, full } = spotsOf(match);
  const when = d ? `${cap(d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace('.', ''))} · ${timeOf(d)}` : '';
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`${when}. ${match.title}. ${match.field_name || ''}. ${joined ? 'Ya estás apuntado' : full ? 'Completo' : remaining != null ? `Quedan ${remaining}` : ''}`}>
      <ImageBackground source={image} blurRadius={PHOTO_BLUR_SMALL} style={styles.rowThumb} imageStyle={{ borderRadius: 10 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowWhen} numberOfLines={1}>{when}<Text style={styles.rowField}>{match.field_name ? `  ·  ${match.field_name}` : ''}</Text></Text>
        <Text style={styles.rowTitle} numberOfLines={1}>{match.title}</Text>
      </View>
      {joined ? (
        <Ionicons name="checkmark-circle" size={20} color={GREEN} />
      ) : (
        <Text style={[styles.rowSpots, full && styles.spotsFull]}>{full ? 'Completo' : remaining != null ? `${remaining} plazas` : ''}</Text>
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
  const days = useMemo(() => buildDays(matches), [matches]);
  const recById = useMemo(() => new Map((recommendations || []).map((r) => [String(r.id), r])), [recommendations]);
  const recDays = useMemo(() => {
    const set = new Set();
    for (const m of matches) {
      const d = toDate(m.starts_at);
      if (d && recById.has(String(m.id))) set.add(dayKey(d));
    }
    return set;
  }, [matches, recById]);
  const firstWithMatches = days.find((d) => d.count > 0)?.key || null;
  const [selected, setSelected] = useState(firstWithMatches);

  // Al cambiar de sede o recargar, si el día elegido se queda sin partidos, salta al primero que tenga.
  useEffect(() => {
    if (!days.some((d) => d.key === selected && d.count > 0)) setSelected(firstWithMatches);
  }, [days, selected, firstWithMatches]);

  const selectedDay = days.find((d) => d.key === selected);
  const dayMatches = useMemo(
    () => matches
      .filter((m) => { const d = toDate(m.starts_at); return d && dayKey(d) === selected; })
      .sort((a, b) => toDate(a.starts_at) - toDate(b.starts_at)),
    [matches, selected]
  );
  // Debajo del día elegido, los siguientes partidos para no dejar la pantalla vacía.
  const later = useMemo(() => {
    const sel = selectedDay?.date;
    if (!sel) return [];
    const end = new Date(sel); end.setDate(end.getDate() + 1);
    return matches
      .filter((m) => { const d = toDate(m.starts_at); return d && d >= end; })
      .sort((a, b) => toDate(a.starts_at) - toDate(b.starts_at))
      .slice(0, 4);
  }, [matches, selectedDay]);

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
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} accessibilityRole="tablist">
            {days.map((day) => (
              <DayChip key={day.key} day={day} active={day.key === selected} recommended={recDays.has(day.key)} onPress={() => setSelected(day.key)} />
            ))}
          </ScrollView>

          {selectedDay ? (
            <Text style={styles.dayTitle}>
              {selectedDay.isToday ? 'Hoy' : cap(selectedDay.date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}
              <Text style={styles.dayTitleMuted}>  ·  {dayMatches.length} partido{dayMatches.length === 1 ? '' : 's'}</Text>
            </Text>
          ) : null}

          {dayMatches.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              image={getImage(m)}
              recommendation={recById.get(String(m.id))}
              joined={joinedIds?.has(String(m.id))}
              onPress={() => onOpenMatch(m)}
            />
          ))}

          {later.length ? (
            <>
              <Text style={styles.laterTitle}>Próximos días</Text>
              {later.map((m) => (
                <LaterRow key={m.id} match={m} image={getImage(m)} joined={joinedIds?.has(String(m.id))} onPress={() => onOpenMatch(m)} />
              ))}
            </>
          ) : null}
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
  days: { gap: 8, paddingVertical: 14 },
  day: { width: 54, paddingVertical: 8, borderRadius: 14, backgroundColor: 'rgba(20,20,24,0.55)', alignItems: 'center', borderWidth: 1, borderColor: '#25252b' },
  dayActive: { backgroundColor: ORANGE, borderColor: ORANGE },
  dayEmpty: { opacity: 0.45 },
  dayWeek: { color: '#9a9aa2', fontSize: 11, fontWeight: '800' },
  dayNum: { color: '#fff', fontSize: 20, fontWeight: '900', marginVertical: 1 },
  dayCount: { color: ORANGE, fontSize: 11, fontWeight: '900' },
  dayCountEmpty: { color: '#6b6b73' },
  dayTextActive: { color: '#fff' },
  dayDot: { position: 'absolute', top: 6, right: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: ORANGE },
  dayTitle: { color: '#fff', fontSize: 17, fontWeight: '900', marginBottom: 10 },
  dayTitleMuted: { color: '#9a9aa2', fontSize: 14, fontWeight: '700' },
  laterTitle: { color: '#9a9aa2', fontSize: 12, fontWeight: '900', letterSpacing: 1, marginTop: 10, marginBottom: 4, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2a2a30' },
  rowThumb: { width: 46, height: 46 },
  rowWhen: { color: '#fff', fontSize: 15, fontWeight: '900' },
  rowField: { color: '#9a9aa2', fontSize: 13, fontWeight: '600' },
  rowTitle: { color: '#9a9aa2', fontSize: 13, marginTop: 2 },
  rowSpots: { color: ORANGE, fontSize: 13, fontWeight: '900' },
  card: { borderRadius: 18, overflow: 'hidden', backgroundColor: 'rgba(20,20,24,0.55)', marginBottom: 12, borderWidth: 1, borderColor: '#232329' },
  cardPhoto: { height: 116 },
  cardPhotoImg: { resizeMode: 'cover' },
  badges: { flexDirection: 'row', gap: 6, padding: 10, flexWrap: 'wrap' },
  timeBadge: { backgroundColor: ORANGE, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 4 },
  timeText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(12,12,15,0.85)', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 5 },
  joinedBadge: { borderWidth: 1, borderColor: 'rgba(62,207,106,0.5)' },
  badgeText: { color: ORANGE, fontSize: 11, fontWeight: '900', letterSpacing: 0.4 },
  cardBody: { paddingHorizontal: 14, paddingTop: 11, paddingBottom: 13 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { color: '#fff', fontSize: 16, fontWeight: '900' },
  cardMeta: { color: '#9a9aa2', fontSize: 13, marginTop: 2 },
  reasons: { color: '#c47a51', fontSize: 12, marginTop: 4 },
  spotsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#2a2a30', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: ORANGE },
  barFull: { backgroundColor: '#55555c' },
  spots: { color: ORANGE, fontSize: 13, fontWeight: '900', minWidth: 62, textAlign: 'right' },
  spotsFull: { color: '#9a9aa2' },
  empty: { alignItems: 'center', paddingVertical: 50, paddingHorizontal: 20, gap: 8 },
  emptyTitle: { color: '#fff', fontSize: 17, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: '#9a9aa2', fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyBtn: { marginTop: 8, backgroundColor: ORANGE, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 },
  emptyBtnText: { color: '#fff', fontWeight: '900' },
  setup: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,90,0,0.10)', borderWidth: 1, borderColor: 'rgba(255,90,0,0.35)' },
  setupTitle: { color: '#fff', fontSize: 14, fontWeight: '900' },
  setupText: { color: '#9a9aa2', fontSize: 12, marginTop: 2, lineHeight: 17 },
});
