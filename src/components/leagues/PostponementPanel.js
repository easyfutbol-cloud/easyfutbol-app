import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { L, pressedFx } from './leagueTheme';
import { getTeam } from '../../data/leaguePreviewData';
import { DEMO_CAPTAIN_TEAM_ID } from '../../data/leagueTeamProfiles';
import {
  approvedOfTeam, openRequestOfTeam, POSTPONE_STATUS, reasonLabel, requestForMatch, slotById, usePostponements, withdrawPostponement,
} from '../../data/leaguePostponements';

const fmt = (iso) => {
  const date = new Date(iso);
  return `${date.getDate()}/${date.getMonth() + 1} · ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

// Estado del aplazamiento de un partido y, para el capitán, acceso a solicitarlo.
export default function PostponementPanel({ match, navigation }) {
  usePostponements();
  const request = requestForMatch(match.id);
  const myTeamPlays = match.homeId === DEMO_CAPTAIN_TEAM_ID || match.awayId === DEMO_CAPTAIN_TEAM_ID;

  if (!request) {
    if (!myTeamPlays || match.status === 'finished') return null;
    const used = approvedOfTeam(DEMO_CAPTAIN_TEAM_ID);
    const open = openRequestOfTeam(DEMO_CAPTAIN_TEAM_ID);
    const blocked = used ? 'Ya habéis usado el aplazamiento de esta fase.' : open ? 'Tenéis otra solicitud en trámite.' : null;
    return (
      <View style={styles.card}>
        <View style={styles.head}>
          <View style={styles.icon}><Ionicons name="calendar-clear-outline" size={17} color={L.accentLight} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>¿No podéis jugar este partido?</Text>
            <Text style={styles.text}>Como capitán puedes pedir un aplazamiento formal. El rival y la organización tienen que aprobarlo.</Text>
          </View>
        </View>
        <Pressable
          disabled={!!blocked}
          onPress={() => navigation.navigate('LeaguePostponeRequest', { matchId: match.id })}
          style={({ pressed }) => [styles.primary, blocked && styles.disabled, pressed && pressedFx]}
        >
          <Text style={styles.primaryText}>Solicitar aplazamiento</Text>
        </Pressable>
        <Text style={styles.hint}>{blocked || '1 aplazamiento por fase regular · mínimo 72 h de antelación'}</Text>
      </View>
    );
  }

  const status = POSTPONE_STATUS[request.status];
  const mine = request.requesterTeamId === DEMO_CAPTAIN_TEAM_ID;
  const open = request.status === 'awaiting_rival' || request.status === 'awaiting_admin';
  const proposed = request.slotIds.map((id) => slotById(match.id, id)).filter(Boolean);
  const rivalSlot = request.rival?.slotId && slotById(match.id, request.rival.slotId);
  const finalSlot = request.decision?.slotId && slotById(match.id, request.decision.slotId);

  const steps = [
    {
      done: true,
      title: `Solicitud de ${getTeam(request.requesterTeamId).name}`,
      lines: [`${reasonLabel(request.reason)} · ${fmt(request.submittedAt)}`, `Propone: ${proposed.map((slot) => `${slot.day} ${slot.time}`).join(' · ')}`],
    },
    {
      done: !!request.rival,
      title: request.rival ? (request.rival.accepted ? `${getTeam(request.rivalTeamId).name} acepta` : `${getTeam(request.rivalTeamId).name} rechaza`) : `Respuesta de ${getTeam(request.rivalTeamId).name}`,
      lines: request.rival ? [rivalSlot ? `Elige ${rivalSlot.day} ${rivalSlot.time}` : null, request.rival.note].filter(Boolean) : ['Pendiente'],
      negative: request.rival && !request.rival.accepted,
    },
    {
      done: !!request.decision,
      title: request.decision ? (request.decision.approved ? 'La organización lo aprueba' : 'La organización lo rechaza') : 'Decisión de la organización',
      lines: request.decision ? [finalSlot ? `Nueva fecha: ${finalSlot.day} · ${finalSlot.time}` : 'Se mantiene la fecha original', request.decision.note].filter(Boolean) : ['Pendiente'],
      negative: request.decision && !request.decision.approved,
    },
  ];

  const withdraw = () => Alert.alert('Retirar solicitud', 'La solicitud de aplazamiento se cancelará y el partido seguirá en su fecha.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Retirar', style: 'destructive', onPress: () => withdrawPostponement(request.id) },
  ]);

  return (
    <View style={styles.card}>
      <View style={styles.statusRow}>
        <Text style={styles.kicker}>APLAZAMIENTO</Text>
        <View style={[styles.badge, { backgroundColor: `${status.color}1F` }]}>
          <View style={[styles.dot, { backgroundColor: status.color }]} />
          <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
        </View>
      </View>
      <Text style={styles.details}>“{request.details}”</Text>
      <View style={styles.timeline}>
        {steps.map((step, index) => (
          <View key={index} style={styles.step}>
            <View style={styles.rail}>
              <View style={[styles.node, step.done && (step.negative ? styles.nodeBad : styles.nodeDone)]}>
                {step.done && <Ionicons name={step.negative ? 'close' : 'checkmark'} size={11} color="#fff" />}
              </View>
              {index < steps.length - 1 && <View style={[styles.line, step.done && styles.lineDone]} />}
            </View>
            <View style={styles.stepBody}>
              <Text style={[styles.stepTitle, !step.done && { color: L.muted }]}>{step.title}</Text>
              {step.lines.map((line) => <Text key={line} style={styles.stepLine}>{line}</Text>)}
            </View>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        {mine && open && <Pressable onPress={withdraw} hitSlop={6}><Text style={[styles.action, { color: L.loss }]}>Retirar solicitud</Text></Pressable>}
        <Pressable onPress={() => navigation.navigate('LeaguePostponements')} hitSlop={6} style={styles.adminLink}>
          <Ionicons name="shield-checkmark-outline" size={13} color={L.muted} />
          <Text style={styles.adminText}>{open ? 'Gestionar (demo)' : 'Ver aplazamientos'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 18, padding: 16, borderRadius: 22, backgroundColor: L.surface, borderWidth: 1, borderColor: 'rgba(251,191,36,0.22)' },
  head: { flexDirection: 'row', gap: 12 },
  icon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: L.accentSoft },
  title: { color: L.text, fontSize: 15, fontWeight: '800' },
  text: { color: L.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  primary: { alignItems: 'center', marginTop: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: L.highlight },
  disabled: { opacity: 0.45 },
  primaryText: { color: L.text, fontSize: 14, fontWeight: '800' },
  hint: { color: L.subtle, fontSize: 11, textAlign: 'center', marginTop: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { color: L.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  details: { color: L.soft, fontSize: 13, lineHeight: 19, fontStyle: 'italic', marginTop: 10 },
  timeline: { marginTop: 14 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 20 },
  node: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: L.subtle, backgroundColor: L.surface },
  nodeDone: { borderColor: L.win, backgroundColor: L.win },
  nodeBad: { borderColor: L.loss, backgroundColor: L.loss },
  line: { flex: 1, width: 2, minHeight: 16, backgroundColor: L.line, marginVertical: 2 },
  lineDone: { backgroundColor: 'rgba(52,211,153,0.4)' },
  stepBody: { flex: 1, paddingBottom: 14 },
  stepTitle: { color: L.text, fontSize: 13, fontWeight: '800', marginTop: 1 },
  stepLine: { color: L.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: L.line },
  action: { fontSize: 13, fontWeight: '800' },
  adminLink: { flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: 'auto' },
  adminText: { color: L.muted, fontSize: 12, fontWeight: '700' },
});
