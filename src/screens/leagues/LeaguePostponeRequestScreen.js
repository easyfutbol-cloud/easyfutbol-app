import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Crest, L, LeagueScreen, pressedFx } from '../../components/leagues/LeagueUI';
import { Field, Pills } from '../../components/leagues/ProfileForm';
import { getMatch, getTeam, postponementSlots, teamPlayers } from '../../data/leaguePreviewData';
import { DEMO_CAPTAIN_TEAM_ID } from '../../data/leagueTeamProfiles';
import { POSTPONE_REASONS, POSTPONE_RULES, submitPostponement } from '../../data/leaguePostponements';

const MIN_DETAILS = 20;
const MAX_SLOTS = 3;

export default function LeaguePostponeRequestScreen({ route, navigation }) {
  const match = getMatch(route.params?.matchId);
  const requesterTeamId = DEMO_CAPTAIN_TEAM_ID;
  const rivalTeamId = match.homeId === requesterTeamId ? match.awayId : match.homeId;
  const captain = teamPlayers(requesterTeamId).find((player) => player.captain);
  const slots = postponementSlots(match);
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [slotIds, setSlotIds] = useState([]);
  const [accepted, setAccepted] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const toggleSlot = (id) => setSlotIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : prev.length >= MAX_SLOTS ? prev : [...prev, id]));
  const missing = [
    !reason && 'el motivo',
    details.trim().length < MIN_DETAILS && `una explicación (mín. ${MIN_DETAILS} caracteres)`,
    !slotIds.length && 'al menos una fecha',
    !accepted && 'aceptar el reglamento',
  ].filter(Boolean);

  const submit = () => {
    if (missing.length) {
      Alert.alert('Falta información', `Añade ${missing.join(', ')}.`);
      return;
    }
    submitPostponement({ matchId: match.id, requesterTeamId, rivalTeamId, submittedBy: captain?.name || 'Capitán', reason, details, slotIds });
    Alert.alert(
      'Solicitud enviada',
      `Hemos avisado al capitán de ${getTeam(rivalTeamId).name}. Hasta que la organización lo apruebe, el partido sigue en su fecha.`,
      [{ text: 'Entendido', onPress: () => navigation.goBack() }]
    );
  };

  return (
    <LeagueScreen onBack={() => navigation.goBack()} backLabel="Cancelar" scroll={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          <Text style={styles.kicker}>SOLICITUD FORMAL</Text>
          <Text style={styles.title}>Aplazar partido</Text>

          <View style={styles.match}>
            <Crest teamId={match.homeId} size={34} />
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={styles.matchTeams} numberOfLines={1}>{getTeam(match.homeId).short} vs {getTeam(match.awayId).short}</Text>
              <Text style={styles.matchMeta}>Jornada {match.round} · {match.day} · {match.time}</Text>
            </View>
            <Crest teamId={match.awayId} size={34} />
          </View>

          <Pills label="Motivo" options={POSTPONE_REASONS} value={reason} onChange={setReason} />
          <Field
            label="Explicación"
            value={details}
            onChange={setDetails}
            max={300}
            multiline
            placeholder="Cuenta al rival y a la organización por qué no podéis jugar en la fecha prevista."
            hint={details.trim().length < MIN_DETAILS ? `Mínimo ${MIN_DETAILS} caracteres` : null}
          />

          <View style={styles.slotsHead}>
            <Text style={styles.label}>FECHAS ALTERNATIVAS</Text>
            <Text style={styles.counter}>{slotIds.length}/{MAX_SLOTS}</Text>
          </View>
          <Text style={styles.help}>Elige hasta {MAX_SLOTS}. El rival escogerá una de ellas.</Text>
          <View style={styles.slots}>
            {slots.map((slot) => {
              const on = slotIds.includes(slot.id);
              return (
                <Pressable key={slot.id} onPress={() => toggleSlot(slot.id)} style={({ pressed }) => [styles.slot, on && styles.slotOn, pressed && pressedFx]}>
                  <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={on ? L.accentLight : L.subtle} />
                  <View>
                    <Text style={[styles.slotDay, on && { color: L.text }]}>{slot.day}</Text>
                    <Text style={styles.slotTime}>{slot.time} · {match.venue}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.rules}>
            <Pressable onPress={() => setShowRules(!showRules)} style={styles.rulesHead}>
              <Ionicons name="document-text-outline" size={16} color={L.soft} />
              <Text style={styles.rulesTitle}>Reglamento de aplazamientos</Text>
              <Ionicons name={showRules ? 'chevron-up' : 'chevron-down'} size={16} color={L.muted} />
            </Pressable>
            {showRules && POSTPONE_RULES.map((rule, index) => (
              <View key={rule} style={styles.rule}>
                <Text style={styles.ruleNumber}>{index + 1}</Text>
                <Text style={styles.ruleText}>{rule}</Text>
              </View>
            ))}
            <Pressable onPress={() => setAccepted(!accepted)} style={styles.accept}>
              <Ionicons name={accepted ? 'checkbox' : 'square-outline'} size={20} color={accepted ? L.accent : L.subtle} />
              <Text style={styles.acceptText}>He leído el reglamento y entiendo que el partido sigue en su fecha hasta que se apruebe.</Text>
            </Pressable>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Text style={styles.footerText} numberOfLines={1}>{missing.length ? `Falta: ${missing.join(', ')}` : `Se enviará a ${getTeam(rivalTeamId).name} y a la organización`}</Text>
          <Pressable onPress={submit} style={({ pressed }) => [styles.submit, missing.length > 0 && styles.submitDisabled, pressed && pressedFx]}>
            <Text style={styles.submitText}>Enviar solicitud formal</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </LeagueScreen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 24 },
  kicker: { color: L.accentLight, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 4 },
  title: { color: L.text, fontSize: 30, fontWeight: '900', letterSpacing: -0.8, marginTop: 4 },
  match: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, marginTop: 14, marginBottom: 22, backgroundColor: L.surface, borderWidth: 1, borderColor: L.line },
  matchTeams: { color: L.text, fontSize: 16, fontWeight: '900' },
  matchMeta: { color: L.muted, fontSize: 12, marginTop: 2 },
  label: { color: L.subtle, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  slotsHead: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  counter: { color: L.subtle, fontSize: 10, fontWeight: '700' },
  help: { color: L.muted, fontSize: 12, marginTop: 4, marginBottom: 10 },
  slots: { gap: 8 },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 14, backgroundColor: L.surface, borderWidth: 1, borderColor: L.line },
  slotOn: { borderColor: 'rgba(255,90,0,0.45)', backgroundColor: 'rgba(255,90,0,0.06)' },
  slotDay: { color: L.soft, fontSize: 14, fontWeight: '800' },
  slotTime: { color: L.muted, fontSize: 12, marginTop: 1 },
  rules: { marginTop: 22, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: L.line },
  rulesHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rulesTitle: { flex: 1, color: L.text, fontSize: 14, fontWeight: '800' },
  rule: { flexDirection: 'row', gap: 10, marginTop: 10 },
  ruleNumber: { width: 18, color: L.accentLight, fontSize: 12, fontWeight: '900' },
  ruleText: { flex: 1, color: L.soft, fontSize: 12, lineHeight: 18 },
  accept: { flexDirection: 'row', gap: 10, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: L.line },
  acceptText: { flex: 1, color: L.soft, fontSize: 12, lineHeight: 18 },
  footer: { paddingTop: 10, paddingBottom: 6, borderTopWidth: 1, borderTopColor: L.line, backgroundColor: L.bg },
  footerText: { color: L.muted, fontSize: 12, marginBottom: 8 },
  submit: { alignItems: 'center', paddingVertical: 14, borderRadius: 14, backgroundColor: L.accent },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
