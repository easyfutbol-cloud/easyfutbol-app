import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, Crest, L, LeagueScreen, PageTitle, pressedFx, Segmented } from '../../components/leagues/LeagueUI';
import LeaguePlayerAvatar from '../../components/leagues/LeaguePlayerAvatar';
import { OverallBadge, POSITION_NAMES } from '../../components/leagues/TransferParts';
import { getTeam, leagueOfTeam } from '../../data/leaguePreviewData';
import { timeAgo, useTeamProfiles } from '../../data/leagueTeamProfiles';
import { decideTransfer, marketPlayer, MAX_SIGNINGS, signingsOf, TRANSFER_STATUS, useTransfers } from '../../data/leagueTransfers';

// Panel de la organización: traspasos acordados que hay que validar.
export default function LeagueTransfersAdminScreen({ navigation }) {
  useTeamProfiles();
  const { interests } = useTransfers();
  const [view, setView] = useState('pending');
  const pending = interests.filter((interest) => interest.status === 'agreed');
  const closed = interests.filter((interest) => interest.status === 'completed' || interest.status === 'rejected');
  const list = view === 'pending' ? pending : closed;

  return (
    <LeagueScreen onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('AdminPanel'))} backLabel="Atrás">
      <PageTitle kicker="ORGANIZACIÓN" title="Traspasos" subtitle="Fichajes en los que jugador y capitán ya están de acuerdo. No es oficial hasta que lo validas." />
      <Segmented options={[['pending', `Por validar${pending.length ? ` · ${pending.length}` : ''}`], ['closed', 'Resueltos']]} value={view} onChange={setView} style={styles.segmented} />
      {list.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name={view === 'pending' ? 'checkmark-done-outline' : 'time-outline'} size={28} color={L.subtle} />
          <Text style={styles.emptyTitle}>{view === 'pending' ? 'Nada pendiente' : 'Sin traspasos resueltos'}</Text>
          {view === 'pending' && <Text style={styles.emptyText}>Prueba desde la liga: acepta la oferta de Titanes FC o libera al jugador que quiere La Banda.</Text>}
        </View>
      ) : list.map((interest) => <TransferCard key={interest.id} interest={interest} />)}
    </LeagueScreen>
  );
}

function TransferCard({ interest }) {
  const [note, setNote] = useState('');
  const player = marketPlayer(interest.playerId);
  const to = getTeam(interest.fromTeamId);
  const status = TRANSFER_STATUS[interest.status];
  const round = leagueOfTeam(interest.fromTeamId).nextRound;
  const approve = () => Alert.alert('Validar traspaso', `${player.name} jugará en ${to.name} desde la jornada ${round}. Se avisará a los dos equipos y al jugador.`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Validar', onPress: () => decideTransfer(interest.id, true, note.trim()) },
  ]);
  const reject = () => {
    if (!note.trim()) {
      Alert.alert('Añade un motivo', 'Escribe una nota para explicar por qué no se valida.');
      return;
    }
    decideTransfer(interest.id, false, note.trim());
  };

  return (
    <Card style={styles.card}>
      <View style={styles.move}>
        {interest.playerTeamId ? <Crest teamId={interest.playerTeamId} size={34} /> : <View style={styles.freeCrest}><Text style={styles.freeCrestText}>LIBRE</Text></View>}
        <Ionicons name="arrow-forward" size={18} color={L.muted} />
        <Crest teamId={interest.fromTeamId} size={34} />
      </View>
      <View style={[styles.badge, { backgroundColor: `${status.color}1F` }]}>
        <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
      </View>
      <View style={styles.player}>
        <LeaguePlayerAvatar name={player.name} playerId={player.free ? undefined : player.id} size={42} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{player.name}</Text>
          <Text style={styles.meta}>{POSITION_NAMES[player.position]} · {player.free ? 'Agente libre' : getTeam(player.teamId).name} → {to.name}</Text>
        </View>
        <OverallBadge playerId={player.id} />
      </View>
      <Text style={styles.facts}>
        Propuesta {timeAgo(interest.createdAt)} · jugador de acuerdo{interest.playerTeamId ? ' · capitán le libera' : ''} · {to.short} lleva {signingsOf(to.id)}/{MAX_SIGNINGS} altas
      </Text>
      {!!interest.message && <Text style={styles.message}>“{interest.message}”</Text>}
      {interest.decision && (
        <Text style={styles.decision}>
          {interest.decision.approved ? `Validado: juega desde la jornada ${interest.decision.round}` : 'No validado'}{interest.decision.note ? ` · “${interest.decision.note}”` : ''}
        </Text>
      )}
      {interest.status === 'agreed' && (
        <>
          <TextInput value={note} onChangeText={setNote} placeholder="Nota para los equipos (obligatoria si no se valida)" placeholderTextColor={L.subtle} multiline maxLength={200} style={styles.note} />
          <View style={styles.actions}>
            <Pressable onPress={reject} style={({ pressed }) => [styles.rejectButton, pressed && pressedFx]}><Text style={styles.rejectText}>No validar</Text></Pressable>
            <Pressable onPress={approve} style={({ pressed }) => [styles.approveButton, pressed && pressedFx]}><Text style={styles.approveText}>Validar traspaso</Text></Pressable>
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  segmented: { marginBottom: 16 },
  card: { marginBottom: 14 },
  move: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  freeCrest: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(52,211,153,0.12)' },
  freeCrestText: { color: L.win, fontSize: 8, fontWeight: '900' },
  badge: { alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, marginTop: 10, marginBottom: 12 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  player: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { color: L.text, fontSize: 15, fontWeight: '800' },
  meta: { color: L.muted, fontSize: 12, marginTop: 2 },
  facts: { color: L.muted, fontSize: 12, lineHeight: 17, marginTop: 12 },
  message: { color: L.soft, fontSize: 13, lineHeight: 19, fontStyle: 'italic', marginTop: 8 },
  decision: { color: L.soft, fontSize: 12, marginTop: 10 },
  note: { minHeight: 60, marginTop: 12, padding: 12, borderRadius: 12, color: L.text, fontSize: 13, textAlignVertical: 'top', backgroundColor: L.bg, borderWidth: 1, borderColor: L.line },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  rejectButton: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(248,113,113,0.35)' },
  rejectText: { color: L.loss, fontSize: 14, fontWeight: '800' },
  approveButton: { flex: 1.6, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: L.accent },
  approveText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  empty: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  emptyTitle: { color: L.text, fontSize: 16, fontWeight: '800' },
  emptyText: { color: L.muted, fontSize: 13, textAlign: 'center', lineHeight: 19, paddingHorizontal: 20 },
});
