import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import { SocialAvatar, resolveSocialAvatarUrl } from '../components/social/SocialComponents';
import WeeklyCard from '../components/profile/WeeklyCard';
import { CARD_BY_KEY, PLUS_CARD_KEY } from '../utils/weeklyCards';

const GOLD = '#F4C95D';
// Motivos habituales al rechazar (el jugador lo lee en el aviso y en su carta).
const REASONS = ['Se ve borrosa o cortada', 'No parece una firma', 'Tiene sombras o fondo sucio'];

function when(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Panel → Firmas Plus: firmas que han subido los Plus, ya limpias (fondo
// transparente). Se ven sobre su carta, como quedarían, para aprobarlas o no.
export default function AdminPlusSignaturesScreen({ navigation }) {
  const [items, setItems] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await api.get('/weekly-cards/admin/plus-signatures');
      setItems(res.data?.items || []);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudieron cargar las firmas');
    } finally {
      setRefreshing(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const review = async (item, approve, reason = null) => {
    try {
      setBusy(item.user_id);
      await api.post(`/weekly-cards/admin/plus-signatures/${item.user_id}`, { approve, reason });
      setItems((list) => (list || []).filter((x) => x.user_id !== item.user_id));
    } catch (e) {
      Alert.alert('Firmas Plus', e?.response?.data?.msg || 'No se pudo guardar');
      load();
    } finally {
      setBusy(null);
    }
  };

  const approve = (item) => Alert.alert('Aprobar firma', `La firma de ${item.name} aparecerá en su carta Plus y le avisaremos.`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Aprobar', onPress: () => review(item, true) },
  ]);
  const reject = (item) => Alert.alert('Rechazar firma', `¿Por qué? ${item.name} lo verá en el aviso y podrá subir otra.`, [
    ...REASONS.map((reason) => ({ text: reason, style: 'destructive', onPress: () => review(item, false, reason) })),
    { text: 'Sin motivo', onPress: () => review(item, false) },
    { text: 'Cancelar', style: 'cancel' },
  ]);

  const theme = CARD_BY_KEY[PLUS_CARD_KEY];
  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#ff5a00" />}
      >
        <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Firmas Plus</Text>
        <Text style={styles.screenSubtitle}>Firmas que han subido los Plus para su carta. Se ven ya en la carta, tal y como quedarían.</Text>

        {items === null && !error ? <ActivityIndicator size="large" color="#ff5a00" style={{ marginTop: 40 }} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {items && !items.length ? (
          <View style={styles.empty}>
            <Ionicons name="checkmark-done-circle-outline" size={40} color="#555" />
            <Text style={styles.emptyText}>No hay firmas pendientes</Text>
          </View>
        ) : null}

        {(items || []).map((item) => {
          const preview = { ...item.card, plus: { ...(item.card?.plus || {}), signature_url: item.pending.url } };
          return (
            <View key={item.user_id} style={styles.item}>
              <TouchableOpacity style={styles.who} onPress={() => navigation.navigate('PlayerSocialProfile', { userId: item.user_id })}>
                <SocialAvatar uri={item.avatar_url} name={item.name} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.meta}>{item.current_url ? 'Cambia su firma' : 'Primera firma'} · {when(item.pending.at)}</Text>
                </View>
              </TouchableOpacity>
              <View style={styles.previewRow}>
                {theme ? <WeeklyCard theme={theme} card={preview} name={item.name} nickname={item.nickname} avatarUrl={item.avatar_url} width={150} animated={false} /> : null}
                <View style={styles.raw}>
                  <Text style={styles.rawLabel}>FIRMA</Text>
                  <View style={styles.rawBox}>
                    <Image source={{ uri: resolveSocialAvatarUrl(item.pending.url) }} resizeMode="contain" tintColor={GOLD} style={styles.rawImage} />
                  </View>
                  {item.current_url ? (
                    <>
                      <Text style={styles.rawLabel}>LA QUE TIENE AHORA</Text>
                      <View style={styles.rawBox}>
                        <Image source={{ uri: resolveSocialAvatarUrl(item.current_url) }} resizeMode="contain" tintColor="#888" style={styles.rawImage} />
                      </View>
                    </>
                  ) : null}
                </View>
              </View>
              {busy === item.user_id ? <ActivityIndicator color={GOLD} style={{ marginTop: 12 }} /> : (
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.rejectBtn} onPress={() => reject(item)}>
                    <Ionicons name="close" size={18} color="#f87171" />
                    <Text style={styles.rejectText}>Rechazar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.approveBtn} onPress={() => approve(item)}>
                    <Ionicons name="checkmark" size={18} color="#161109" />
                    <Text style={styles.approveText}>Aprobar</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  content: { padding: 16, paddingBottom: 48 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  backText: { color: '#ccc', fontSize: 13, fontWeight: '700' },
  screenTitle: { color: '#fff', fontSize: 24, fontWeight: '900' },
  screenSubtitle: { color: '#999', fontSize: 13, marginTop: 4, marginBottom: 16 },
  error: { color: '#f87171', textAlign: 'center', marginTop: 30 },
  empty: { alignItems: 'center', marginTop: 50, gap: 10 },
  emptyText: { color: '#888', fontSize: 15, fontWeight: '700' },
  item: { backgroundColor: '#111114', borderRadius: 16, borderWidth: 1, borderColor: '#26262b', padding: 14, marginBottom: 14 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { color: '#fff', fontSize: 16, fontWeight: '800' },
  meta: { color: '#999', fontSize: 12, marginTop: 2 },
  previewRow: { flexDirection: 'row', gap: 12, marginTop: 12, alignItems: 'flex-start' },
  raw: { flex: 1 },
  rawLabel: { color: '#888', fontSize: 10, fontWeight: '900', letterSpacing: 1, marginBottom: 5 },
  rawBox: { backgroundColor: '#0a0a0a', borderRadius: 10, borderWidth: 1, borderColor: '#2a2a2e', height: 64, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  rawImage: { width: '88%', height: 52 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  rejectBtn: { flex: 1, flexDirection: 'row', gap: 6, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(248,113,113,0.5)', alignItems: 'center', justifyContent: 'center' },
  rejectText: { color: '#f87171', fontWeight: '800' },
  approveBtn: { flex: 1, flexDirection: 'row', gap: 6, minHeight: 46, borderRadius: 12, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  approveText: { color: '#161109', fontWeight: '900' },
});
