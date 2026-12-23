import { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { api } from '../../api/client';
import { SocialAvatar } from '../social/SocialComponents';

const TEAM = { white: 'Blancos', black: 'Negros' };

const resultText = (item) => {
  if (item.status === 'expired') return 'No salió nadie a tiempo';
  if (item.status === 'undone') return 'Deshecho por la organización';
  return item.accepted_name ? `Cambio hecho con ${item.accepted_name}` : 'Cambio hecho: había sitio';
};

/** Pestaña "Cambios" de la plantilla: cerrar a mano una solicitud Plus o deshacer un cambio. */
export default function TeamChangesPanel({ items, roster, onChanged }) {
  const [picking, setPicking] = useState(null);
  const [busy, setBusy] = useState(false);

  const send = async (request) => {
    setBusy(true);
    try {
      await request();
      setPicking(null);
      await onChanged();
    } catch (error) {
      Alert.alert('Cambio de equipo', error.response?.data?.msg || 'No se pudo hacer el cambio');
    } finally {
      setBusy(false);
    }
  };

  const swap = (item, player) => Alert.alert(
    'Intercambiar sitios',
    `${item.name} pasa a ${TEAM[item.to_color]} y ${player.name} a ${TEAM[item.from_color]}. Avisamos a los dos.\n\nHazlo solo si ${player.name} te ha dicho que sí.`,
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Intercambiar', onPress: () => send(() => api.post(`/admin/team-changes/${item.id}/swap`, { inscription_id: player.inscription_id })) },
    ]
  );

  const undo = (item) => Alert.alert(
    'Deshacer el cambio',
    `${item.name} vuelve a ${TEAM[item.from_color]}${item.accepted_name ? ` y ${item.accepted_name} a ${TEAM[item.to_color]}` : ''}. Les avisamos y ${item.name} no podrá volver a pedirlo en este partido.`,
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Deshacer', style: 'destructive', onPress: () => send(() => api.post(`/admin/team-changes/${item.id}/undo`)) },
    ]
  );

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Cambios de equipo</Text>
      <Text style={styles.text}>La app avisa al otro equipo. Si nadie acepta y has hablado con alguien, ciérralo tú aquí.</Text>
      {!items.length ? <Text style={styles.empty}>Nadie ha pedido cambiar en este partido.</Text> : null}
      {items.map((item) => (
        <View key={item.id} style={styles.item}>
          <View style={styles.row}>
            <SocialAvatar uri={item.avatar_url} name={item.name} size={43} />
            <View style={styles.copy}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>{`${TEAM[item.from_color]} → ${TEAM[item.to_color]}`}</Text>
              <Text style={[styles.meta, item.status === 'open' && styles.waiting]}>
                {item.status === 'open' ? `Esperando${item.declines ? ` · ${item.declines} ${item.declines === 1 ? 'ha dicho' : 'han dicho'} que no` : ''}` : resultText(item)}
              </Text>
            </View>
            {item.status === 'open' ? (
              <TouchableOpacity style={styles.primary} onPress={() => setPicking(picking === item.id ? null : item.id)} disabled={busy} accessibilityRole="button">
                <Text style={styles.primaryText}>{picking === item.id ? 'Cerrar' : 'Cambiar con…'}</Text>
              </TouchableOpacity>
            ) : item.status === 'done' ? (
              <TouchableOpacity style={styles.secondary} onPress={() => undo(item)} disabled={busy} accessibilityRole="button">
                <Text style={styles.secondaryText}>Deshacer</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {picking === item.id && item.status === 'open' ? (
            <View style={styles.choices}>
              {(roster[item.to_color] || []).filter((player) => player.status === 'confirmed' && Number(player.user_id) !== Number(item.user_id)).map((player) => (
                <TouchableOpacity key={player.inscription_id} style={styles.choice} onPress={() => swap(item, player)} disabled={busy} accessibilityRole="button">
                  <Text style={styles.choiceText}>{player.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 23, padding: 17, borderWidth: 1, borderColor: '#29292d' },
  title: { color: '#fff', fontSize: 19, fontWeight: '900' },
  text: { color: '#a0a0a8', fontSize: 13, lineHeight: 18, marginTop: 4, marginBottom: 6 },
  empty: { color: '#8a8a92', fontSize: 13, textAlign: 'center', paddingVertical: 24 },
  item: { borderTopWidth: 1, borderTopColor: '#29292d', paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  copy: { flex: 1 },
  name: { color: '#fff', fontWeight: '900', fontSize: 14 },
  meta: { color: '#a0a0a8', fontSize: 12, marginTop: 2 },
  waiting: { color: '#f4c95d' },
  primary: { backgroundColor: '#ff5a00', borderRadius: 11, paddingHorizontal: 12, minHeight: 40, justifyContent: 'center' },
  primaryText: { color: '#0d0d0f', fontSize: 12, fontWeight: '900' },
  secondary: { borderWidth: 1, borderColor: '#4a4a52', borderRadius: 11, paddingHorizontal: 12, minHeight: 40, justifyContent: 'center' },
  secondaryText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  choice: { backgroundColor: '#25252a', borderRadius: 12, paddingHorizontal: 13, minHeight: 40, justifyContent: 'center' },
  choiceText: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
