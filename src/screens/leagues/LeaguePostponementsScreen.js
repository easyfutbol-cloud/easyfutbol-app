import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, Crest, L, LeagueScreen, PageTitle, pressedFx, Segmented } from '../../components/leagues/LeagueUI';
import { getMatch, getTeam, leagueOfTeam } from '../../data/leaguePreviewData';
import {
  decidePostponement, POSTPONE_STATUS, reasonLabel, resetPostponementsDemo, respondAsRival, slotById, usePostponements,
} from '../../data/leaguePostponements';

export default function LeaguePostponementsScreen({ navigation }) {
  const requests = usePostponements();
  const [view, setView] = useState('open');
  const open = requests.filter((request) => request.status === 'awaiting_rival' || request.status === 'awaiting_admin');
  const closed = requests.filter((request) => !open.includes(request));
  const list = view === 'open' ? open : closed;

  const reset = () => Alert.alert('Restablecer demo', 'Se borran las solicitudes y vuelve la de ejemplo.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Restablecer', style: 'destructive', onPress: resetPostponementsDemo },
  ]);

  return (
    <LeagueScreen onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('AdminPanel'))} backLabel="Atrás">
      <PageTitle kicker="ORGANIZACIÓN" title="Aplazamientos" subtitle="Solicitudes formales de los capitanes. El partido no se mueve hasta que lo apruebas." />
      <Segmented options={[['open', `En trámite${open.length ? ` · ${open.length}` : ''}`], ['closed', 'Resueltas']]} value={view} onChange={setView} style={styles.segmented} />
      {list.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name={view === 'open' ? 'checkmark-done-outline' : 'time-outline'} size={28} color={L.subtle} />
          <Text style={styles.emptyTitle}>{view === 'open' ? 'Nada pendiente' : 'Sin solicitudes resueltas'}</Text>
        </View>
      ) : list.map((request) => (
        <RequestCard key={request.id} request={request} onOpenMatch={() => navigation.navigate('LeagueMatchDetail', { matchId: request.matchId })} />
      ))}
      <Pressable onPress={reset} style={styles.reset}>
        <Ionicons name="refresh-outline" size={14} color={L.subtle} />
        <Text style={styles.resetText}>Restablecer datos de la demo</Text>
      </Pressable>
    </LeagueScreen>
  );
}

function RequestCard({ request, onOpenMatch }) {
  const match = getMatch(request.matchId);
  const status = POSTPONE_STATUS[request.status];
  const proposed = request.slotIds.map((id) => slotById(match.id, id)).filter(Boolean);
  const [slotId, setSlotId] = useState(request.rival?.slotId || request.slotIds[0]);
  const [note, setNote] = useState('');
  const rival = getTeam(request.rivalTeamId);
  const needsNote = () => {
    if (note.trim()) return false;
    Alert.alert('Añade un motivo', 'Escribe una nota para explicar el rechazo.');
    return true;
  };

  const rivalAccept = () => respondAsRival(request.id, { accepted: true, slotId, note });
  const rivalReject = () => { if (!needsNote()) respondAsRival(request.id, { accepted: false, note }); };
  const approve = () => {
    const slot = slotById(match.id, slotId);
    Alert.alert('Aprobar aplazamiento', `El partido pasará al ${slot.day} a las ${slot.time}. Se avisará a los dos equipos.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Aprobar', onPress: () => decidePostponement(request.id, { approved: true, slotId, note }) },
    ]);
  };
  const reject = () => { if (!needsNote()) decidePostponement(request.id, { approved: false, note }); };

  return (
    <Card style={styles.card}>
      <Pressable onPress={onOpenMatch} style={styles.matchRow}>
        <Crest teamId={match.homeId} size={30} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.matchTeams}>{getTeam(match.homeId).short} vs {getTeam(match.awayId).short}</Text>
          <Text style={styles.matchMeta}>{leagueOfTeam(match.homeId).name} · J{match.round} · {match.day} {match.time}</Text>
        </View>
        <Crest teamId={match.awayId} size={30} />
      </Pressable>
      <View style={[styles.badge, { backgroundColor: `${status.color}1F` }]}>
        <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
      </View>

      <Text style={styles.label}>SOLICITA {getTeam(request.requesterTeamId).name.toUpperCase()} · {request.submittedBy}</Text>
      <Text style={styles.reason}>{reasonLabel(request.reason)}</Text>
      <Text style={styles.details}>“{request.details}”</Text>

      {request.rival && (
        <View style={styles.answer}>
          <Ionicons name={request.rival.accepted ? 'checkmark-circle' : 'close-circle'} size={16} color={request.rival.accepted ? L.win : L.loss} />
          <Text style={styles.answerText}>
            {rival.name} {request.rival.accepted ? `acepta el ${slotById(match.id, request.rival.slotId)?.day}` : 'rechaza'}{request.rival.note ? ` · “${request.rival.note}”` : ''}
          </Text>
        </View>
      )}
      {request.decision && (
        <View style={styles.answer}>
          <Ionicons name={request.decision.approved ? 'shield-checkmark' : 'shield-outline'} size={16} color={request.decision.approved ? L.win : L.loss} />
          <Text style={styles.answerText}>
            {request.decision.approved ? `Aprobado: ${slotById(match.id, request.decision.slotId)?.day} · ${slotById(match.id, request.decision.slotId)?.time}` : 'Rechazado por la organización'}
            {request.decision.note ? ` · “${request.decision.note}”` : ''}
          </Text>
        </View>
      )}

      {(request.status === 'awaiting_rival' || request.status === 'awaiting_admin') && (
        <>
          <Text style={[styles.label, { marginTop: 14 }]}>{request.status === 'awaiting_rival' ? `RESPONDER COMO ${rival.name.toUpperCase()} (DEMO)` : 'FECHA FINAL'}</Text>
          <View style={styles.slots}>
            {proposed.map((slot) => {
              const on = slot.id === slotId;
              const rivalPick = slot.id === request.rival?.slotId;
              return (
                <Pressable key={slot.id} onPress={() => setSlotId(slot.id)} style={[styles.slot, on && styles.slotOn]}>
                  <Text style={[styles.slotText, on && { color: L.text }]}>{slot.day} · {slot.time}</Text>
                  {rivalPick && <Text style={styles.slotTag}>elegida por el rival</Text>}
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={request.status === 'awaiting_rival' ? 'Nota para el otro capitán (obligatoria si rechazas)' : 'Nota para los capitanes (obligatoria si rechazas)'}
            placeholderTextColor={L.subtle}
            multiline
            maxLength={200}
            style={styles.note}
          />
          <View style={styles.actions}>
            <Pressable onPress={request.status === 'awaiting_rival' ? rivalReject : reject} style={({ pressed }) => [styles.rejectButton, pressed && pressedFx]}>
              <Text style={styles.rejectText}>Rechazar</Text>
            </Pressable>
            <Pressable onPress={request.status === 'awaiting_rival' ? rivalAccept : approve} style={({ pressed }) => [styles.approveButton, pressed && pressedFx]}>
              <Text style={styles.approveText}>{request.status === 'awaiting_rival' ? 'Aceptar fecha' : 'Aprobar y mover partido'}</Text>
            </Pressable>
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  segmented: { marginBottom: 16 },
  card: { marginBottom: 14 },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  matchTeams: { color: L.text, fontSize: 15, fontWeight: '900' },
  matchMeta: { color: L.muted, fontSize: 11, marginTop: 2 },
  badge: { alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, marginTop: 10, marginBottom: 12 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  label: { color: L.subtle, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  reason: { color: L.text, fontSize: 14, fontWeight: '800', marginTop: 6 },
  details: { color: L.soft, fontSize: 13, lineHeight: 19, fontStyle: 'italic', marginTop: 4 },
  answer: { flexDirection: 'row', gap: 8, marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)' },
  answerText: { flex: 1, color: L.soft, fontSize: 12, lineHeight: 17 },
  slots: { gap: 6, marginTop: 8 },
  slot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 11, borderRadius: 12, borderWidth: 1, borderColor: L.line },
  slotOn: { borderColor: 'rgba(255,90,0,0.45)', backgroundColor: 'rgba(255,90,0,0.06)' },
  slotText: { color: L.soft, fontSize: 13, fontWeight: '700' },
  slotTag: { color: L.win, fontSize: 10, fontWeight: '800' },
  note: { minHeight: 60, marginTop: 10, padding: 12, borderRadius: 12, color: L.text, fontSize: 13, textAlignVertical: 'top', backgroundColor: L.bg, borderWidth: 1, borderColor: L.line },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  rejectButton: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(248,113,113,0.35)' },
  rejectText: { color: L.loss, fontSize: 14, fontWeight: '800' },
  approveButton: { flex: 1.6, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: L.accent },
  approveText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  empty: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  emptyTitle: { color: L.text, fontSize: 16, fontWeight: '800' },
  reset: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14 },
  resetText: { color: L.subtle, fontSize: 12, fontWeight: '600' },
});
