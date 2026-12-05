// Piezas de la bolsa de jugadores: tarjeta de un interés (enviado o recibido) y la
// hoja para mostrar interés por un jugador.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Crest, L, pressedFx } from './LeagueUI';
import LeaguePlayerAvatar from './LeaguePlayerAvatar';
import { getTeam } from '../../data/leaguePreviewData';
import { leagueCardOf } from '../../data/leaguePlayerCard';
import { DEMO_CAPTAIN_TEAM_ID, DEMO_PLAYER_ID, timeAgo } from '../../data/leagueTeamProfiles';
import {
  answerAsCaptain, answerAsPlayer, captainOf, marketPlayer, needsCaptain, recipientsFor, showInterest, TRANSFER_STATUS, withdrawInterest,
} from '../../data/leagueTransfers';

export const POSITION_NAMES = { POR: 'Portero', DEF: 'Defensa', MED: 'Centrocampista', DEL: 'Delantero' };

// Media de la carta para jugadores de la liga; los agentes libres aún no tienen.
export function OverallBadge({ playerId, size = 'md' }) {
  const card = marketPlayer(playerId)?.free ? null : leagueCardOf(playerId);
  if (!card) return <View style={[styles.badge, styles.badgeNew]}><Text style={styles.badgeNewText}>NUEVO</Text></View>;
  return (
    <View style={[styles.badge, size === 'lg' && styles.badgeLg]}>
      <Text style={[styles.badgeValue, size === 'lg' && { fontSize: 20 }]}>{card.provisional ? '–' : card.overall}</Text>
      <Text style={styles.badgeLabel}>MEDIA</Text>
    </View>
  );
}

const ANSWER = {
  yes: { icon: 'checkmark-circle', color: L.win, text: 'Le interesa' },
  no: { icon: 'close-circle', color: L.loss, text: 'No le interesa' },
  release: { icon: 'checkmark-circle', color: L.win, text: 'Le libera' },
  keep: { icon: 'close-circle', color: L.loss, text: 'No le libera' },
  null: { icon: 'time-outline', color: L.muted, text: 'Sin responder' },
};

function Step({ label, value, override }) {
  const info = override || ANSWER[value ?? 'null'];
  return (
    <View style={styles.step}>
      <Ionicons name={info.icon} size={15} color={info.color} />
      <Text style={styles.stepLabel}>{label}</Text>
      <Text style={[styles.stepValue, { color: info.color }]}>{info.text}</Text>
    </View>
  );
}

// Un interés visto desde el usuario de la demo: como capitán que ficha, como jugador
// pretendido o como capitán del equipo del jugador.
export function InterestCard({ interest, onOpenPlayer }) {
  const player = marketPlayer(interest.playerId);
  const from = getTeam(interest.fromTeamId);
  const status = TRANSFER_STATUS[interest.status];
  const sentByMe = interest.fromTeamId === DEMO_CAPTAIN_TEAM_ID;
  const aboutMe = interest.playerId === DEMO_PLAYER_ID;
  const captainNeeded = needsCaptain(interest);
  const open = interest.status === 'open';
  const askPlayer = open && aboutMe && !interest.player;
  const askCaptain = open && !sentByMe && captainNeeded && interest.playerTeamId === DEMO_CAPTAIN_TEAM_ID && !interest.captain;
  const playerCaptain = interest.playerTeamId ? captainOf(interest.playerTeamId) : null;
  const adminStep = interest.status === 'completed'
    ? { icon: 'shield-checkmark', color: L.win, text: `Validado · desde J${interest.decision?.round}` }
    : interest.status === 'rejected'
      ? { icon: 'shield-outline', color: L.loss, text: 'No validado' }
      : interest.status === 'agreed'
        ? { icon: 'hourglass-outline', color: '#60A5FA', text: 'Revisando' }
        : { icon: 'ellipse-outline', color: L.subtle, text: 'Después' };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Crest teamId={interest.fromTeamId} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>{sentByMe ? 'TU EQUIPO SE INTERESA' : aboutMe ? 'SE INTERESAN POR TI' : 'QUIEREN A UN JUGADOR TUYO'}</Text>
          <Text style={styles.title} numberOfLines={1}>{sentByMe ? player.name : from.name}</Text>
          <Text style={styles.meta}>{timeAgo(interest.createdAt)}{!sentByMe && !aboutMe ? ` · por ${player.name}` : ''}</Text>
        </View>
        <View style={[styles.status, { backgroundColor: `${status.color}1F` }]}>
          <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
        </View>
      </View>

      <Pressable disabled={player.free || !onOpenPlayer} onPress={() => onOpenPlayer?.(player.id)} style={({ pressed }) => [styles.player, pressed && pressedFx]}>
        <LeaguePlayerAvatar name={player.name} playerId={player.free ? undefined : player.id} size={38} />
        <View style={{ flex: 1 }}>
          <Text style={styles.playerName} numberOfLines={1}>{player.name}</Text>
          <Text style={styles.playerMeta} numberOfLines={1}>{POSITION_NAMES[player.position]} · {player.free ? 'Agente libre' : getTeam(player.teamId).name}</Text>
        </View>
        <OverallBadge playerId={player.id} />
      </Pressable>

      {!!interest.message && <Text style={styles.message}>“{interest.message}”</Text>}

      <View style={styles.steps}>
        <Step label="Jugador" value={interest.player} />
        {captainNeeded && <Step label={`Capitán${playerCaptain ? ` (${playerCaptain.name.split(' ')[0]})` : ''}`} value={interest.captain} />}
        <Step label="Organización" override={adminStep} />
      </View>

      {askPlayer && (
        <View style={styles.actions}>
          <Pressable onPress={() => answerAsPlayer(interest.id, false)} style={({ pressed }) => [styles.secondary, pressed && pressedFx]}>
            <Text style={styles.secondaryText}>No me interesa</Text>
          </Pressable>
          <Pressable onPress={() => answerAsPlayer(interest.id, true)} style={({ pressed }) => [styles.primary, pressed && pressedFx]}>
            <Text style={styles.primaryText}>Me interesa</Text>
          </Pressable>
        </View>
      )}
      {askPlayer && !captainNeeded && <Text style={styles.hint}>Como eres el capitán de tu equipo, con tu respuesta basta.</Text>}
      {askCaptain && (
        <View style={styles.actions}>
          <Pressable onPress={() => answerAsCaptain(interest.id, false)} style={({ pressed }) => [styles.secondary, pressed && pressedFx]}>
            <Text style={styles.secondaryText}>No le libero</Text>
          </Pressable>
          <Pressable onPress={() => answerAsCaptain(interest.id, true)} style={({ pressed }) => [styles.primary, pressed && pressedFx]}>
            <Text style={styles.primaryText}>Liberar</Text>
          </Pressable>
        </View>
      )}
      {sentByMe && open && (
        <Pressable onPress={() => withdrawInterest(interest.id)} style={({ pressed }) => [styles.withdraw, pressed && pressedFx]}>
          <Text style={styles.withdrawText}>Retirar interés</Text>
        </Pressable>
      )}
    </View>
  );
}

// Hoja para mostrar interés: a quién se avisa, mensaje opcional y confirmación.
export function InterestSheet({ playerId, onClose }) {
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(null);
  if (!playerId) return null;
  const player = marketPlayer(playerId);
  const { captain } = recipientsFor(playerId);
  const recipients = [
    { name: player.name, role: 'Jugador', icon: 'person' },
    ...(captain ? [{ name: captain.name, role: `Capitán de ${getTeam(player.teamId).name}`, icon: 'shield' }] : []),
  ];
  const send = () => setSent(showInterest(playerId, message).sent);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          {sent ? (
            <View style={styles.done}>
              <View style={styles.doneIcon}><Ionicons name="paper-plane" size={24} color="#fff" /></View>
              <Text style={styles.doneTitle}>Interés enviado</Text>
              <Text style={styles.doneText}>Les ha llegado la notificación a la vez:</Text>
              {sent.map((item) => (
                <View key={item.to} style={styles.recipient}>
                  <Ionicons name="checkmark-circle" size={18} color={L.win} />
                  <Text style={styles.recipientName}>{item.to}</Text>
                  <Text style={styles.recipientRole}>{item.role}</Text>
                </View>
              ))}
              <Text style={styles.doneHint}>Te avisaremos cuando respondan. En la demo, las respuestas llegan en unos segundos.</Text>
              <Pressable onPress={onClose} style={({ pressed }) => [styles.primary, { marginTop: 16, alignSelf: 'stretch' }, pressed && pressedFx]}>
                <Text style={styles.primaryText}>Entendido</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.sheetPlayer}>
                <LeaguePlayerAvatar name={player.name} playerId={player.free ? undefined : player.id} size={52} featured />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetName}>{player.name}</Text>
                  <Text style={styles.playerMeta}>{POSITION_NAMES[player.position]} · {player.free ? 'Agente libre' : getTeam(player.teamId).name}</Text>
                </View>
                <OverallBadge playerId={player.id} size="lg" />
              </View>
              <Text style={styles.label}>SE AVISARÁ A</Text>
              {recipients.map((item) => (
                <View key={item.name} style={styles.recipient}>
                  <Ionicons name={item.icon} size={15} color={L.accentLight} />
                  <Text style={styles.recipientName}>{item.name}</Text>
                  <Text style={styles.recipientRole}>{item.role}</Text>
                </View>
              ))}
              <Text style={[styles.label, { marginTop: 14 }]}>MENSAJE (OPCIONAL)</Text>
              <TextInput
                value={message}
                onChangeText={setMessage}
                placeholder="Cuéntale por qué encaja en tu equipo"
                placeholderTextColor={L.subtle}
                multiline
                maxLength={200}
                style={styles.input}
              />
              <Pressable onPress={send} style={({ pressed }) => [styles.primary, { marginTop: 14 }, pressed && pressedFx]}>
                <Text style={styles.primaryText}>Enviar interés</Text>
              </Pressable>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14, padding: 16, borderRadius: 20, backgroundColor: L.surface, borderWidth: 1, borderColor: L.line, borderTopColor: L.highlight },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kicker: { color: L.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  title: { color: L.text, fontSize: 16, fontWeight: '800', marginTop: 2 },
  meta: { color: L.muted, fontSize: 11, marginTop: 1 },
  status: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, maxWidth: 120 },
  statusText: { fontSize: 10, fontWeight: '800', textAlign: 'center' },
  player: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.04)' },
  playerName: { color: L.text, fontSize: 14, fontWeight: '800' },
  playerMeta: { color: L.muted, fontSize: 12, marginTop: 1 },
  message: { color: L.soft, fontSize: 13, lineHeight: 19, fontStyle: 'italic', marginTop: 12 },
  steps: { marginTop: 12, gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepLabel: { flex: 1, color: L.soft, fontSize: 13, fontWeight: '600' },
  stepValue: { fontSize: 12, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  primary: { flex: 1.4, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: L.accent },
  primaryText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  secondary: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: L.line, backgroundColor: 'rgba(255,255,255,0.04)' },
  secondaryText: { color: L.soft, fontSize: 14, fontWeight: '800' },
  hint: { color: L.muted, fontSize: 11, marginTop: 8, textAlign: 'center' },
  withdraw: { alignSelf: 'center', marginTop: 12, paddingVertical: 6 },
  withdrawText: { color: L.muted, fontSize: 12, fontWeight: '700' },
  badge: { alignItems: 'center', justifyContent: 'center', minWidth: 44, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 10, backgroundColor: L.accentSoft, borderWidth: 1, borderColor: 'rgba(255,90,0,0.3)' },
  badgeLg: { minWidth: 54, paddingVertical: 6 },
  badgeValue: { color: L.text, fontSize: 16, fontWeight: '900' },
  badgeLabel: { color: L.accentLight, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  badgeNew: { backgroundColor: 'rgba(52,211,153,0.1)', borderColor: 'rgba(52,211,153,0.35)' },
  badgeNewText: { color: L.win, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { padding: 20, paddingBottom: 36, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: L.raised, borderWidth: 1, borderColor: L.line },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', marginBottom: 16 },
  sheetPlayer: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  sheetName: { color: L.text, fontSize: 18, fontWeight: '900' },
  label: { color: L.subtle, fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginBottom: 8 },
  recipient: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  recipientName: { color: L.text, fontSize: 14, fontWeight: '700' },
  recipientRole: { flex: 1, color: L.muted, fontSize: 12, textAlign: 'right' },
  input: { minHeight: 70, padding: 12, borderRadius: 12, color: L.text, fontSize: 13, textAlignVertical: 'top', backgroundColor: L.bg, borderWidth: 1, borderColor: L.line },
  done: { alignItems: 'center' },
  doneIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: L.accent, marginBottom: 12 },
  doneTitle: { color: L.text, fontSize: 20, fontWeight: '900' },
  doneText: { color: L.soft, fontSize: 13, marginTop: 6, marginBottom: 8 },
  doneHint: { color: L.muted, fontSize: 12, textAlign: 'center', marginTop: 10, lineHeight: 17 },
});
