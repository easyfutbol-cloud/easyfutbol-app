import React, { useEffect } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { L, LeagueScreen, PageTitle, pressedFx, Section } from '../../components/leagues/LeagueUI';
import { InterestCard } from '../../components/leagues/TransferParts';
import { timeAgo, useTeamProfiles } from '../../data/leagueTeamProfiles';
import { awaitingMe, markAllRead, resetTransfersDemo, unreadCount, useTransfers } from '../../data/leagueTransfers';

const AUDIENCE = { player: 'Como jugador', captain: 'Como capitán', interested: 'Tu equipo' };

// Avisos de la liga del usuario de la demo. Las propuestas pendientes se responden aquí mismo.
export default function LeagueNotificationsScreen({ navigation }) {
  useTeamProfiles();
  const { notifications } = useTransfers();
  const unread = unreadCount();
  const pending = awaitingMe();

  // Al salir de la pantalla se dan por leídos.
  useEffect(() => () => markAllRead(), []);

  const reset = () => Alert.alert('Restablecer demo', 'Se borran los intereses, avisos y traspasos, y vuelven los de ejemplo.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Restablecer', style: 'destructive', onPress: resetTransfersDemo },
  ]);

  return (
    <LeagueScreen hideBell onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('LeagueHome'))} backLabel="Atrás">
      <PageTitle kicker="AVISOS" title="Notificaciones" subtitle={unread ? `Tienes ${unread} sin leer.` : 'Estás al día.'} />

      {pending.length > 0 && (
        <Section title="Te toca responder" style={styles.firstSection}>
          {pending.map((interest) => (
            <InterestCard key={interest.id} interest={interest} onOpenPlayer={(playerId) => navigation.navigate('LeaguePlayer', { playerId })} />
          ))}
        </Section>
      )}

      <Section title="Todas">
        {notifications.length === 0 && <Text style={styles.empty}>No tienes avisos.</Text>}
        {notifications.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => navigation.navigate('LeagueMarket', { view: 'mine' })}
            style={({ pressed }) => [styles.item, !item.read && styles.unread, pressed && pressedFx]}
          >
            <View style={[styles.icon, !item.read && { backgroundColor: L.accent }]}>
              <Ionicons name={item.icon || 'notifications'} size={16} color={item.read ? L.muted : '#fff'} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.meta}>{AUDIENCE[item.audience] || 'Liga'} · {timeAgo(item.createdAt)}</Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
            </View>
            {!item.read && <View style={styles.dot} />}
          </Pressable>
        ))}
      </Section>

      <Pressable onPress={reset} style={styles.reset}>
        <Ionicons name="refresh-outline" size={14} color={L.subtle} />
        <Text style={styles.resetText}>Restablecer datos de la demo</Text>
      </Pressable>
    </LeagueScreen>
  );
}

const styles = StyleSheet.create({
  firstSection: { marginTop: 4 },
  item: { flexDirection: 'row', gap: 12, padding: 14, marginBottom: 8, borderRadius: 18, backgroundColor: L.surface, borderWidth: 1, borderColor: L.line },
  unread: { borderColor: 'rgba(255,138,76,0.3)', backgroundColor: '#16130F' },
  icon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  meta: { color: L.muted, fontSize: 11, fontWeight: '700' },
  title: { color: L.text, fontSize: 14, fontWeight: '800', marginTop: 2 },
  body: { color: L.soft, fontSize: 13, lineHeight: 18, marginTop: 3 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: L.accent, marginTop: 4 },
  empty: { color: L.muted, fontSize: 13, textAlign: 'center', paddingVertical: 24 },
  reset: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14 },
  resetText: { color: L.subtle, fontSize: 12, fontWeight: '600' },
});
