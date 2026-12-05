import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { L, pressedFx } from './leagueTheme';
import { getTeam, suspensionFor } from '../../data/leaguePreviewData';
import { DEMO_PLAYER_ID } from '../../data/leagueTeamProfiles';
import { callupSummary, MIN_PLAYERS, RESPONSES, responseOf, setResponse, useCallups } from '../../data/leagueCallups';
import { scheduleOf, usePostponements } from '../../data/leaguePostponements';

// Resumen de la convocatoria de tu equipo y tu respuesta rápida.
export default function CallupCard({ match, teamId, navigation, showMatch }) {
  useCallups();
  usePostponements();
  const summary = callupSummary(match, teamId);
  const mine = summary.squad.some((row) => row.player.id === DEMO_PLAYER_ID);
  const myResponse = mine ? responseOf(match.id, DEMO_PLAYER_ID) : null;
  const mySuspension = mine ? suspensionFor(DEMO_PLAYER_ID, match.round) : null;
  const rivalId = match.homeId === teamId ? match.awayId : match.homeId;
  const schedule = scheduleOf(match);
  const short = summary.yes + summary.maybe < MIN_PLAYERS;
  const progress = Math.min(1, summary.yes / MIN_PLAYERS);
  const published = summary.published;
  const calledMe = published?.playerIds.includes(DEMO_PLAYER_ID);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.icon}><Ionicons name="people-outline" size={17} color={L.accentLight} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>CONVOCATORIA{published ? ' · PUBLICADA' : ''}</Text>
          <Text style={styles.title} numberOfLines={1}>{showMatch ? `vs ${getTeam(rivalId).name}` : getTeam(teamId).name}</Text>
          {showMatch && <Text style={styles.meta}>Jornada {match.round} · {schedule.day} · {schedule.time}{schedule.postponed ? ' · aplazado' : ''}</Text>}
        </View>
        <Text style={styles.count}><Text style={{ color: short ? L.gold : L.win }}>{summary.yes}</Text>/{MIN_PLAYERS}</Text>
      </View>

      <View style={styles.track}><View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: summary.yes >= MIN_PLAYERS ? L.win : L.gold }]} /></View>
      <View style={styles.counts}>
        <Count color={RESPONSES.yes.color} value={summary.yes} label="van" />
        <Count color={RESPONSES.maybe.color} value={summary.maybe} label="duda" />
        <Count color={RESPONSES.no.color} value={summary.no} label="no" />
        <Count color={L.subtle} value={summary.pending} label="sin responder" />
        {summary.suspended > 0 && <Count color={L.loss} value={summary.suspended} label="sancion." />}
      </View>

      {mine && (
        mySuspension ? (
          <View style={styles.notice}>
            <Ionicons name="ban-outline" size={15} color={L.loss} />
            <Text style={styles.noticeText}>Estás sancionado para este partido.</Text>
          </View>
        ) : published ? (
          <View style={[styles.notice, calledMe && styles.noticeOk]}>
            <Ionicons name={calledMe ? 'checkmark-circle' : 'information-circle-outline'} size={15} color={calledMe ? L.win : L.muted} />
            <Text style={styles.noticeText}>{calledMe ? 'Estás convocado. ¡A por ello!' : 'No estás en la convocatoria de este partido.'}</Text>
          </View>
        ) : (
          <>
            <Text style={styles.ask}>¿Vas a jugar?</Text>
            <View style={styles.answers}>
              {Object.entries(RESPONSES).map(([key, info]) => {
                const active = myResponse === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setResponse(match.id, DEMO_PLAYER_ID, active ? null : key)}
                    style={({ pressed }) => [styles.answer, active && { backgroundColor: `${info.color}22`, borderColor: `${info.color}88` }, pressed && pressedFx]}
                  >
                    <Ionicons name={info.icon} size={16} color={active ? info.color : L.muted} />
                    <Text style={[styles.answerText, active && { color: L.text }]}>{info.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )
      )}

      {short && !published && (
        <Text style={styles.warning}>Faltan confirmaciones para llegar al mínimo de {MIN_PLAYERS}.</Text>
      )}

      <Pressable onPress={() => navigation.navigate('LeagueCallUp', { matchId: match.id, teamId })} style={({ pressed }) => [styles.manage, pressed && pressedFx]}>
        <Text style={styles.manageText}>{published ? 'Ver convocatoria' : 'Gestionar convocatoria'}</Text>
        <Ionicons name="chevron-forward" size={15} color={L.accentLight} />
      </Pressable>
    </View>
  );
}

function Count({ color, value, label }) {
  return (
    <View style={styles.countItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.countText}><Text style={styles.countValue}>{value}</Text> {label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 18, padding: 16, borderRadius: 22, backgroundColor: L.surface, borderWidth: 1, borderColor: L.line, borderTopColor: L.highlight },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: L.accentSoft },
  kicker: { color: L.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  title: { color: L.text, fontSize: 16, fontWeight: '800', marginTop: 2 },
  meta: { color: L.muted, fontSize: 12, marginTop: 1 },
  count: { color: L.muted, fontSize: 22, fontWeight: '900' },
  track: { height: 6, borderRadius: 3, marginTop: 14, backgroundColor: 'rgba(255,255,255,0.06)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  countItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  countText: { color: L.muted, fontSize: 12 },
  countValue: { color: L.text, fontWeight: '800' },
  ask: { color: L.soft, fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  answers: { flexDirection: 'row', gap: 8 },
  answer: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: L.line, backgroundColor: 'rgba(255,255,255,0.04)' },
  answerText: { color: L.soft, fontSize: 13, fontWeight: '800' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)' },
  noticeOk: { backgroundColor: 'rgba(52,211,153,0.08)' },
  noticeText: { flex: 1, color: L.soft, fontSize: 12, fontWeight: '600' },
  warning: { color: L.gold, fontSize: 12, fontWeight: '600', marginTop: 10 },
  manage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: L.line },
  manageText: { color: L.accentLight, fontSize: 13, fontWeight: '800' },
});
