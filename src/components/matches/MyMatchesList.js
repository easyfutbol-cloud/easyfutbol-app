import React, { useCallback, useState } from 'react';
import { ImageBackground, RefreshControl, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PHOTO_BLUR } from '../../theme';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';
import SegmentedControl from '../SegmentedControl';

// Mis partidos (opción A): el próximo partido delante con lo que necesitas para ir
// (cuenta atrás, camiseta, cómo llegar, invitar, equipos) y el resto en filas
// compactas. En «Jugados», tu resumen de temporada y cada partido con su resultado
// y tus números, sin tener que entrar.

const ORANGE = '#FF5A00';
const TABS = [
  { value: 'upcoming', label: 'Próximos' },
  { value: 'past', label: 'Jugados' },
];
const RESULT = {
  win: { letter: 'V', label: 'Victoria', color: '#3ecf6a' },
  loss: { letter: 'D', label: 'Derrota', color: '#ef4b4b' },
  draw: { letter: 'E', label: 'Empate', color: '#a1a1aa' },
};

const dateOf = (m) => {
  const d = new Date(m.start_time || m.date);
  return Number.isNaN(d.getTime()) ? null : d;
};
const timeOf = (d) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const dayLabel = (d) => {
  const today = new Date();
  const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1);
  if (d.toDateString() === today.toDateString()) return 'Hoy';
  if (d.toDateString() === tomorrow.toDateString()) return 'Mañana';
  return cap(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
};
const shortDay = (d) => cap(d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''));
const countdown = (d, now) => {
  const min = Math.round((d - now) / 60000);
  if (min <= 0) return 'En juego';
  if (min < 60) return `Faltan ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Faltan ${h} h`;
  const days = Math.round(h / 24);
  return `Faltan ${days} ${days === 1 ? 'día' : 'días'}`;
};
const shirtOf = (t) => {
  const n = String(t || '').toLowerCase();
  if (n.includes('blanc') || n.includes('white')) return 'blanca';
  if (n.includes('negr') || n.includes('black')) return 'negra';
  return null;
};
const myEntry = (m) => (m.inscriptions || []).find((e) => !e.reserved_by_other) || (m.inscriptions || [])[0] || m;
const num = (v) => Number(v) || 0;

export default function MyMatchesList({ navigation, upcoming, past, tab, onTab, onOpen, refreshing, onRefresh, getField, openLocation, getImage }) {
  const [season, setSeason] = useState(null);
  const now = new Date();

  useFocusEffect(useCallback(() => {
    let active = true;
    api.get('/stats/me/season')
      .then((res) => { if (active) setSeason(res.data?.data || null); })
      .catch(() => {});
    return () => { active = false; };
  }, []));

  const invite = async (m) => {
    const d = dateOf(m);
    const field = getField(m.field || m.campo || m.location)?.name;
    try {
      await Share.share({
        message: [`⚽ ${m.title || 'Partido EasyFutbol'}`, d ? `${dayLabel(d)} a las ${timeOf(d)}` : null, field, '¿Te vienes? Reserva tu plaza en la app de EasyFutbol.'].filter(Boolean).join('\n'),
      });
    } catch {}
  };

  const next = upcoming[0];
  const rest = upcoming.slice(1);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ORANGE} />}
    >
      <Text style={styles.title}>Mis partidos</Text>
      <SegmentedControl options={TABS} value={tab} onChange={onTab} accessibilityLabel="Filtrar partidos" />

      {tab === 'upcoming' ? (
        next ? (
          <>
            <NextMatch
              match={next}
              now={now}
              field={getField(next.field || next.campo || next.location)}
              image={getImage(next)}
              onOpen={() => onOpen(next)}
              onDirections={(url) => openLocation(url)}
              onInvite={() => invite(next)}
            />
            {rest.length ? <Text style={styles.section}>Después</Text> : null}
            {rest.map((m) => <UpcomingRow key={m.id} match={m} field={getField(m.field || m.campo || m.location)} onPress={() => onOpen(m)} />)}
          </>
        ) : (
          <Empty
            icon="calendar-outline"
            title="No tienes partidos próximos"
            text="Apúntate a uno y aquí verás la hora, tu camiseta y cómo llegar."
            cta="Ver partidos"
            onPress={() => navigation.navigate('Matchs')}
          />
        )
      ) : past.length ? (
        <>
          {season && num(season.matches_played) > 0 ? (
            <View style={styles.summary}>
              <Summary value={num(season.matches_played)} label="jugados" />
              <Summary value={season.win_rate != null ? `${Math.round(num(season.win_rate))}%` : '–'} label="victorias" accent />
              <Summary value={num(season.goals)} label="goles" />
              <Summary value={num(season.mvp_count)} label="MVP" />
            </View>
          ) : null}
          {past.map((m) => <PlayedRow key={m.id} match={m} onPress={() => onOpen(m)} />)}
        </>
      ) : (
        <Empty
          icon="football-outline"
          title="Aún no has jugado"
          text="Cuando acabe tu primer partido verás aquí el resultado, el MVP y tus números."
          cta="Ver partidos"
          onPress={() => navigation.navigate('Matchs')}
        />
      )}
    </ScrollView>
  );
}

function NextMatch({ match, now, field, image, onOpen, onDirections, onInvite }) {
  const d = dateOf(match);
  const entry = myEntry(match);
  const shirt = shirtOf(entry.ticket_type || match.ticket_type);
  const entries = (match.inscriptions || []).filter((e) => !e.reserved_by_other).length;
  const reservedBy = (match.inscriptions || []).find((e) => e.reserved_by_other);
  return (
    <View style={styles.hero}>
      <TouchableOpacity activeOpacity={0.92} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Tu próximo partido: ${d ? `${dayLabel(d)} a las ${timeOf(d)}` : ''}, ${field?.name || ''}. Ver detalles`}>
        <ImageBackground source={image} blurRadius={PHOTO_BLUR} style={styles.heroPhoto} imageStyle={styles.heroImg}>
          <LinearGradient colors={['rgba(8,8,10,0.15)', 'rgba(8,8,10,0.6)', 'rgba(8,8,10,0.97)']} locations={[0, 0.45, 1]} style={styles.heroShade}>
            <View style={styles.heroTopRow}>
              <Text style={styles.heroTag}>{d ? countdown(d, now).toUpperCase() : 'PRÓXIMO'}</Text>
              <Ionicons name="chevron-forward" size={20} color="#fff" />
            </View>
            <View>
              <Text style={styles.heroDay}>{d ? dayLabel(d) : ''}</Text>
              <Text style={styles.heroWhen}>{d ? timeOf(d) : ''} · {field?.name || 'Campo'}</Text>
              <Text style={styles.heroTitle} numberOfLines={1}>{match.title}</Text>
              <View style={styles.chips}>
                <Chip icon="shirt-outline" text={shirt ? `Camiseta ${shirt}` : 'Camiseta: se asigna antes del partido'} />
                {entries > 1 ? <Chip icon="ticket-outline" text={`${entries} entradas`} /> : null}
                {reservedBy ? <Chip icon="person-outline" text={`Reservado por ${reservedBy.reserved_by_name || 'otro jugador'}`} /> : null}
              </View>
            </View>
          </LinearGradient>
        </ImageBackground>
      </TouchableOpacity>
      <View style={styles.actions}>
        <Action icon="navigate" label="Cómo llegar" onPress={() => field?.mapsUrl && onDirections(field.mapsUrl)} />
        <Action icon="person-add" label="Invitar" onPress={onInvite} />
        <Action icon="people" label="Equipos" onPress={onOpen} />
      </View>
    </View>
  );
}

function UpcomingRow({ match, field, onPress }) {
  const d = dateOf(match);
  const shirt = shirtOf(myEntry(match).ticket_type || match.ticket_type);
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={`${match.title}, ${d ? `${dayLabel(d)} a las ${timeOf(d)}` : ''}, ${field?.name || ''}`}>
      <View style={styles.dateBox}>
        <Text style={styles.dateDay}>{d ? d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '').toUpperCase() : ''}</Text>
        <Text style={styles.dateNum}>{d ? d.getDate() : ''}</Text>
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle} numberOfLines={1}>{d ? timeOf(d) : ''} · {field?.name || 'Campo'}</Text>
        <Text style={styles.rowMeta} numberOfLines={1}>{match.title}{shirt ? ` · camiseta ${shirt}` : ''}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#71717a" />
    </TouchableOpacity>
  );
}

function PlayedRow({ match, onPress }) {
  const d = dateOf(match);
  const r = RESULT[String(match.result || '').toLowerCase()];
  const e = myEntry(match);
  const goals = num(e.goals ?? e.goles);
  const assists = num(e.assists ?? e.asistencias);
  const saves = num(e.saves ?? e.paradas);
  const mvp = Boolean(Number(e.is_mvp) || e.is_mvp === true);
  const bits = [
    goals ? `${goals} ${goals === 1 ? 'gol' : 'goles'}` : null,
    assists ? `${assists} asist.` : null,
    saves ? `${saves} ${saves === 1 ? 'parada' : 'paradas'}` : null,
  ].filter(Boolean);
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={`${match.title}, ${d ? shortDay(d) : ''}, ${r ? r.label : 'resultado pendiente'}${bits.length ? `, ${bits.join(', ')}` : ''}${mvp ? ', fuiste MVP' : ''}`}>
      <View style={[styles.result, { backgroundColor: r ? r.color : '#26262b' }]}>
        <Text style={[styles.resultText, !r && styles.resultPending]}>{r ? r.letter : '–'}</Text>
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle} numberOfLines={1}>{d ? shortDay(d) : ''} · {match.field || 'Campo'}</Text>
        <Text style={styles.rowMeta} numberOfLines={1}>{bits.length ? bits.join(' · ') : r ? r.label : 'Resultado pendiente'}</Text>
      </View>
      {mvp ? <View style={styles.mvp}><Ionicons name="star" size={11} color="#000" /><Text style={styles.mvpText}>MVP</Text></View> : null}
      <Ionicons name="chevron-forward" size={18} color="#71717a" />
    </TouchableOpacity>
  );
}

const Chip = ({ icon, text }) => (
  <View style={styles.chip}>
    <Ionicons name={icon} size={13} color="#fff" />
    <Text style={styles.chipText}>{text}</Text>
  </View>
);
const Action = ({ icon, label, onPress }) => (
  <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={label}>
    <Ionicons name={icon} size={18} color={ORANGE} />
    <Text style={styles.actionText}>{label}</Text>
  </TouchableOpacity>
);
const Summary = ({ value, label, accent }) => (
  <View style={styles.sumBox}>
    <Text style={[styles.sumValue, accent && { color: ORANGE }]}>{value}</Text>
    <Text style={styles.sumLabel}>{label}</Text>
  </View>
);
const Empty = ({ icon, title, text, cta, onPress }) => (
  <View style={styles.empty}>
    <Ionicons name={icon} size={40} color={ORANGE} />
    <Text style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.emptyText}>{text}</Text>
    <TouchableOpacity onPress={onPress} style={styles.emptyCta} accessibilityRole="button">
      <Text style={styles.emptyCtaText}>{cta}</Text>
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 120 },
  title: { color: '#fff', fontSize: 30, fontWeight: '900', letterSpacing: -0.5, marginBottom: 14 },
  section: { color: '#a1a1aa', fontSize: 12, fontWeight: '900', letterSpacing: 1.2, marginTop: 22, marginBottom: 10, textTransform: 'uppercase' },
  hero: { marginTop: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: '#141416', borderWidth: 1, borderColor: '#232327' },
  heroPhoto: { height: 250 },
  heroImg: { borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  heroShade: { flex: 1, padding: 16, justifyContent: 'space-between' },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroTag: { color: '#fff', backgroundColor: ORANGE, overflow: 'hidden', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  heroDay: { color: ORANGE, fontSize: 14, fontWeight: '900' },
  heroWhen: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.5, marginTop: 1 },
  heroTitle: { color: '#d4d4d8', fontSize: 14, fontWeight: '700', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 },
  chipText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  actions: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#232327' },
  action: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12 },
  actionText: { color: '#e4e4e7', fontSize: 12, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 16, borderWidth: 1, borderColor: '#232327', padding: 12, marginBottom: 8 },
  dateBox: { width: 46, height: 50, borderRadius: 12, backgroundColor: 'rgba(255,90,0,0.12)', borderWidth: 1, borderColor: 'rgba(255,90,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  dateDay: { color: ORANGE, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  dateNum: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: -1 },
  rowInfo: { flex: 1 },
  rowTitle: { color: '#fff', fontSize: 15, fontWeight: '800' },
  rowMeta: { color: '#a1a1aa', fontSize: 12.5, marginTop: 2 },
  result: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  resultText: { color: '#000', fontSize: 18, fontWeight: '900' },
  resultPending: { color: '#71717a' },
  mvp: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#ffd56b', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 },
  mvpText: { color: '#000', fontSize: 10.5, fontWeight: '900' },
  summary: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 14 },
  sumBox: { flex: 1, backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 14, borderWidth: 1, borderColor: '#232327', paddingVertical: 10, alignItems: 'center' },
  sumValue: { color: '#fff', fontSize: 20, fontWeight: '900' },
  sumLabel: { color: '#a1a1aa', fontSize: 11, fontWeight: '800', marginTop: 1 },
  empty: { alignItems: 'center', backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 20, borderWidth: 1, borderColor: '#232327', padding: 24, marginTop: 16 },
  emptyTitle: { color: '#fff', fontSize: 18, fontWeight: '900', marginTop: 10, textAlign: 'center' },
  emptyText: { color: '#a1a1aa', fontSize: 14, marginTop: 6, textAlign: 'center', lineHeight: 20 },
  emptyCta: { backgroundColor: ORANGE, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 11, marginTop: 16 },
  emptyCtaText: { color: '#fff', fontSize: 14, fontWeight: '900' },
});
