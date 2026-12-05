import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Crest, L, LeagueScreen, pressedFx } from '../../components/leagues/LeagueUI';
import LeaguePlayerAvatar from '../../components/leagues/LeaguePlayerAvatar';
import { getMatch, getTeam } from '../../data/leaguePreviewData';
import { DEMO_CAPTAIN_TEAM_ID, DEMO_PLAYER_ID } from '../../data/leagueTeamProfiles';
import {
  callupSummary, MAX_CALLED, MIN_PLAYERS, publishCallup, RESPONSES, setResponse, unpublishCallup, useCallups,
} from '../../data/leagueCallups';
import { approvedOfTeam, openRequestOfTeam, requestForMatch, scheduleOf, usePostponements } from '../../data/leaguePostponements';

const GROUPS = [
  ['yes', 'Confirmados'],
  ['maybe', 'En duda'],
  [null, 'Sin responder'],
  ['no', 'No pueden'],
];
const REASON = { red: 'Roja directa', yellows: 'Acumulación de amarillas' };

export default function LeagueCallUpScreen({ route, navigation }) {
  useCallups();
  usePostponements();
  const match = getMatch(route.params?.matchId);
  const teamId = route.params?.teamId || DEMO_CAPTAIN_TEAM_ID;
  const isCaptain = teamId === DEMO_CAPTAIN_TEAM_ID;
  const summary = callupSummary(match, teamId);
  const schedule = scheduleOf(match);
  const published = summary.published;
  const [selected, setSelected] = useState(() => published?.playerIds || summary.squad.filter((row) => row.response === 'yes' && !row.suspension).map((row) => row.player.id));
  const [editing, setEditing] = useState(!published);
  const rivalId = match.homeId === teamId ? match.awayId : match.homeId;
  const suspended = summary.squad.filter((row) => row.suspension);
  const short = summary.yes + summary.maybe < MIN_PLAYERS;
  const canPostpone = isCaptain && !requestForMatch(match.id) && !approvedOfTeam(teamId) && !openRequestOfTeam(teamId);

  const grouped = useMemo(() => GROUPS.map(([value, title]) => ({
    title,
    value,
    rows: summary.squad.filter((row) => !row.suspension && row.response === value),
  })).filter((group) => group.rows.length), [summary]);

  const toggle = (playerId) => setSelected((prev) => (prev.includes(playerId) ? prev.filter((id) => id !== playerId) : prev.length >= MAX_CALLED ? prev : [...prev, playerId]));

  const remind = () => Alert.alert('Recordatorio enviado', `En la liga real, ${summary.pending} jugadores recibirían un aviso para responder a la convocatoria.`);

  const publish = () => {
    const doPublish = () => {
      publishCallup(match.id, teamId, selected);
      setEditing(false);
    };
    if (selected.length < MIN_PLAYERS) {
      Alert.alert('Menos del mínimo', `Solo hay ${selected.length} convocados y hacen falta ${MIN_PLAYERS} para jugar. ¿Publicar igualmente?`, [
        { text: 'Revisar', style: 'cancel' },
        { text: 'Publicar', onPress: doPublish },
      ]);
      return;
    }
    doPublish();
  };

  return (
    <LeagueScreen onBack={() => navigation.goBack()} backLabel="Atrás" tint={getTeam(teamId).color}>
      <Text style={styles.kicker}>CONVOCATORIA · JORNADA {match.round}</Text>
      <View style={styles.match}>
        <Crest teamId={teamId} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={styles.matchTitle}>{getTeam(teamId).name}</Text>
          <Text style={styles.matchMeta}>vs {getTeam(rivalId).name}</Text>
          <Text style={styles.matchMeta}>{schedule.day} · {schedule.time} · {match.venue}</Text>
        </View>
      </View>

      <View style={styles.stats}>
        <Big value={summary.yes} label="Van" color={RESPONSES.yes.color} />
        <Big value={summary.maybe} label="Duda" color={RESPONSES.maybe.color} />
        <Big value={summary.no} label="No" color={RESPONSES.no.color} />
        <Big value={summary.pending} label="Sin resp." color={L.muted} />
      </View>

      {short && (
        <View style={styles.alert}>
          <Ionicons name="warning-outline" size={17} color={L.gold} />
          <View style={{ flex: 1 }}>
            <Text style={styles.alertTitle}>Peligra el partido</Text>
            <Text style={styles.alertText}>Entre confirmados y dudas no llegáis a {MIN_PLAYERS}. {canPostpone ? 'Puedes pedir un aplazamiento formal.' : ''}</Text>
            {canPostpone && (
              <Pressable onPress={() => navigation.navigate('LeaguePostponeRequest', { matchId: match.id })} hitSlop={6}>
                <Text style={styles.alertLink}>Solicitar aplazamiento</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {published && !editing ? (
        <View style={styles.publishedBox}>
          <View style={styles.publishedHead}>
            <Ionicons name="megaphone-outline" size={16} color={L.win} />
            <Text style={styles.publishedTitle}>Convocatoria publicada · {published.playerIds.length} jugadores</Text>
          </View>
          {summary.squad.filter((row) => published.playerIds.includes(row.player.id)).map((row) => (
            <PlayerRow key={row.player.id} row={row} called />
          ))}
          {isCaptain && (
            <View style={styles.publishedActions}>
              <Pressable onPress={() => setEditing(true)} hitSlop={6}><Text style={styles.actionText}>Editar</Text></Pressable>
              <Pressable onPress={() => { unpublishCallup(match.id, teamId); setEditing(true); }} hitSlop={6}><Text style={[styles.actionText, { color: L.loss }]}>Retirar</Text></Pressable>
            </View>
          )}
        </View>
      ) : (
        <>
          {isCaptain && (
            <View style={styles.captainBar}>
              <Text style={styles.captainText}>Toca a los jugadores para convocarlos ({selected.length}/{MAX_CALLED})</Text>
              {summary.pending > 0 && (
                <Pressable onPress={remind} hitSlop={6} style={styles.remind}>
                  <Ionicons name="notifications-outline" size={13} color={L.accentLight} />
                  <Text style={styles.remindText}>Recordar</Text>
                </Pressable>
              )}
            </View>
          )}
          {grouped.map((group) => (
            <View key={group.title} style={styles.group}>
              <Text style={styles.groupTitle}>{group.title.toUpperCase()} · {group.rows.length}</Text>
              <View style={styles.list}>
                {group.rows.map((row) => (
                  <PlayerRow
                    key={row.player.id}
                    row={row}
                    selectable={isCaptain}
                    called={selected.includes(row.player.id)}
                    onPress={() => toggle(row.player.id)}
                    onRespond={row.player.id === DEMO_PLAYER_ID ? (value) => setResponse(match.id, DEMO_PLAYER_ID, value) : null}
                  />
                ))}
              </View>
            </View>
          ))}
        </>
      )}

      {suspended.length > 0 && (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>SANCIONADOS · {suspended.length}</Text>
          <View style={styles.list}>
            {suspended.map((row) => (
              <View key={row.player.id} style={[styles.row, styles.rowDisabled]}>
                <LeaguePlayerAvatar name={row.player.name} playerId={row.player.id} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{row.player.name}</Text>
                  <Text style={styles.sanction}>{REASON[row.suspension.reason]} · no puede jugar esta jornada</Text>
                </View>
                <Ionicons name="ban-outline" size={18} color={L.loss} />
              </View>
            ))}
          </View>
        </View>
      )}

      {isCaptain && editing && (
        <Pressable onPress={publish} style={({ pressed }) => [styles.publish, pressed && pressedFx]}>
          <Ionicons name="megaphone-outline" size={17} color="#fff" />
          <Text style={styles.publishText}>Publicar convocatoria ({selected.length})</Text>
        </Pressable>
      )}
      <Text style={styles.foot}>Mínimo {MIN_PLAYERS} jugadores para jugar · máximo {MAX_CALLED} convocados. Los sancionados no pueden ser convocados.</Text>
    </LeagueScreen>
  );
}

function PlayerRow({ row, selectable, called, onPress, onRespond }) {
  const response = row.response ? RESPONSES[row.response] : null;
  const me = row.player.id === DEMO_PLAYER_ID;
  return (
    <View>
      <Pressable disabled={!selectable} onPress={onPress} style={({ pressed }) => [styles.row, called && selectable && styles.rowCalled, pressed && pressedFx]}>
        <LeaguePlayerAvatar name={row.player.name} playerId={row.player.id} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{row.player.name}{me ? '  · Tú' : ''}{row.player.captain ? '  (C)' : ''}</Text>
          <Text style={styles.position}>#{row.player.number} · {row.player.position}</Text>
        </View>
        {response ? <Ionicons name={response.icon} size={18} color={response.color} /> : <Text style={styles.pending}>—</Text>}
        {selectable && <Ionicons name={called ? 'checkbox' : 'square-outline'} size={20} color={called ? L.accent : L.subtle} />}
      </Pressable>
      {onRespond && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.myAnswers}>
          {Object.entries(RESPONSES).map(([key, info]) => (
            <Pressable key={key} onPress={() => onRespond(row.response === key ? null : key)} style={[styles.myAnswer, row.response === key && { borderColor: info.color, backgroundColor: `${info.color}1F` }]}>
              <Text style={[styles.myAnswerText, row.response === key && { color: L.text }]}>{info.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function Big({ value, label, color }) {
  return (
    <View style={styles.big}>
      <Text style={[styles.bigValue, { color }]}>{value}</Text>
      <Text style={styles.bigLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { color: L.accentLight, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 6 },
  match: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10, marginBottom: 16 },
  matchTitle: { color: L.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.6 },
  matchMeta: { color: L.muted, fontSize: 13, marginTop: 1 },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  big: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 16, backgroundColor: L.surface, borderWidth: 1, borderColor: L.line },
  bigValue: { fontSize: 24, fontWeight: '900' },
  bigLabel: { color: L.muted, fontSize: 11, fontWeight: '700', marginTop: 1 },
  alert: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16, marginBottom: 16, backgroundColor: 'rgba(251,191,36,0.07)', borderWidth: 1, borderColor: 'rgba(251,191,36,0.25)' },
  alertTitle: { color: L.gold, fontSize: 14, fontWeight: '800' },
  alertText: { color: L.soft, fontSize: 12, lineHeight: 18, marginTop: 2 },
  alertLink: { color: L.accentLight, fontSize: 13, fontWeight: '800', marginTop: 8 },
  captainBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  captainText: { flex: 1, color: L.muted, fontSize: 12 },
  remind: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: L.accentSoft },
  remindText: { color: L.accentLight, fontSize: 12, fontWeight: '800' },
  group: { marginBottom: 16 },
  groupTitle: { color: L.subtle, fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginBottom: 8 },
  list: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 10, borderRadius: 14, backgroundColor: L.surface, borderWidth: 1, borderColor: L.line },
  rowCalled: { borderColor: 'rgba(255,90,0,0.45)', backgroundColor: 'rgba(255,90,0,0.06)' },
  rowDisabled: { opacity: 0.7 },
  name: { color: L.text, fontSize: 14, fontWeight: '700' },
  position: { color: L.subtle, fontSize: 11, marginTop: 1 },
  pending: { color: L.subtle, fontSize: 16, fontWeight: '800' },
  sanction: { color: L.loss, fontSize: 11, fontWeight: '700', marginTop: 1 },
  myAnswers: { gap: 6, paddingTop: 6, paddingLeft: 54 },
  myAnswer: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: L.line },
  myAnswerText: { color: L.muted, fontSize: 12, fontWeight: '800' },
  publishedBox: { padding: 14, borderRadius: 18, gap: 6, marginBottom: 16, backgroundColor: 'rgba(52,211,153,0.05)', borderWidth: 1, borderColor: 'rgba(52,211,153,0.22)' },
  publishedHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  publishedTitle: { color: L.win, fontSize: 14, fontWeight: '800' },
  publishedActions: { flexDirection: 'row', gap: 20, marginTop: 8 },
  actionText: { color: L.text, fontSize: 13, fontWeight: '800' },
  publish: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 14, backgroundColor: L.accent, marginTop: 4 },
  publishText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  foot: { color: L.subtle, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 12 },
});
