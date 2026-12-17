import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../api/client';
import { uploadForm } from '../api/upload';
import { SocialAvatar, resolveSocialAvatarUrl } from '../components/social/SocialComponents';
import WeeklyCard from '../components/profile/WeeklyCard';
import { CARD_BY_KEY, PLUS_CARD_KEY } from '../utils/weeklyCards';

const GOLD = '#F4C95D';
const BASE = String(api?.defaults?.baseURL || '').replace(/\/+$/, '');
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
  // Firma recibida por WhatsApp: elegir jugador con carta Plus y subir la foto (queda aprobada)
  const [holders, setHolders] = useState(null);
  const [query, setQuery] = useState('');
  const [placing, setPlacing] = useState(null);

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

  const openHolders = async () => {
    setQuery('');
    setHolders([]);
    try {
      const res = await api.get('/weekly-cards/admin/plus-signatures/holders');
      setHolders(res.data?.items || []);
    } catch (e) {
      setHolders(null);
      Alert.alert('Firmas Plus', e?.response?.data?.msg || 'No se pudieron cargar los jugadores');
    }
  };

  const placeFor = async (player) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [3, 1], quality: 0.9 });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      setPlacing(player.user_id);
      const raw = await AsyncStorage.getItem('token');
      let token = raw;
      try { const parsed = JSON.parse(raw || 'null'); token = parsed?.access_token || parsed?.token || raw; } catch { /* token en texto */ }
      const form = new FormData();
      form.append('photo', { uri: result.assets[0].uri, type: 'image/jpeg', name: 'firma.jpg' });
      const res = await uploadForm(`${BASE}/weekly-cards/admin/plus-signatures/${player.user_id}/photo`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.msg || 'No se pudo poner la firma');
      setHolders(null);
      Alert.alert('Firma puesta', `La firma ya está en la carta Plus de ${player.name} y le hemos avisado.`);
      load();
    } catch (e) {
      Alert.alert('Firmas Plus', e.message || 'No se pudo poner la firma');
    } finally {
      setPlacing(null);
    }
  };

  const q = query.trim().toLowerCase();
  const shownHolders = (holders || []).filter((h) => !q || `${h.name || ''} ${h.nickname || ''}`.toLowerCase().includes(q));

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
        <TouchableOpacity style={styles.whatsappBtn} onPress={openHolders} accessibilityRole="button">
          <Ionicons name="logo-whatsapp" size={18} color="#25D366" />
          <Text style={styles.whatsappText}>Poner firma recibida por WhatsApp</Text>
        </TouchableOpacity>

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

      <Modal visible={holders !== null} transparent animationType="slide" onRequestClose={() => setHolders(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>¿De quién es la firma?</Text>
            <Text style={styles.modalHint}>Elige al jugador y luego la foto que te ha mandado. Se limpia igual y queda puesta ya aprobada.</Text>
            <TextInput value={query} onChangeText={setQuery} placeholder="Buscar por nombre" placeholderTextColor="#666" style={styles.search} autoCorrect={false} />
            <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
              {holders && !holders.length ? <ActivityIndicator color={GOLD} style={{ marginVertical: 20 }} /> : null}
              {shownHolders.map((h) => (
                <TouchableOpacity key={h.user_id} style={styles.holder} onPress={() => placeFor(h)} disabled={placing !== null}>
                  <SocialAvatar uri={h.avatar_url} name={h.name} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{h.name}</Text>
                    <Text style={styles.meta}>{h.signature_url ? 'Ya tiene firma: se sustituye' : 'Sin firma'}</Text>
                  </View>
                  {placing === h.user_id ? <ActivityIndicator color={GOLD} /> : <Ionicons name="image-outline" size={20} color="#aaa" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity onPress={() => setHolders(null)} style={styles.modalClose}>
              <Text style={styles.backText}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 48 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  backText: { color: '#ccc', fontSize: 13, fontWeight: '700' },
  screenTitle: { color: '#fff', fontSize: 24, fontWeight: '900' },
  screenSubtitle: { color: '#999', fontSize: 13, marginTop: 4, marginBottom: 16 },
  error: { color: '#f87171', textAlign: 'center', marginTop: 30 },
  whatsappBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(37,211,102,0.45)', backgroundColor: 'rgba(37,211,102,0.08)', borderRadius: 12, paddingVertical: 12, marginBottom: 16 },
  whatsappText: { color: '#25D366', fontWeight: '800', fontSize: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#141416', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, paddingBottom: 34 },
  modalTitle: { color: '#fff', fontSize: 19, fontWeight: '900' },
  modalHint: { color: '#999', fontSize: 13, marginTop: 4, marginBottom: 12 },
  search: { backgroundColor: '#0a0a0a', borderRadius: 10, borderWidth: 1, borderColor: '#2a2a2e', color: '#fff', paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  holder: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#222' },
  modalClose: { alignSelf: 'center', marginTop: 12, padding: 8 },
  empty: { alignItems: 'center', marginTop: 50, gap: 10 },
  emptyText: { color: '#888', fontSize: 15, fontWeight: '700' },
  item: { backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 16, borderWidth: 1, borderColor: '#26262b', padding: 14, marginBottom: 14 },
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
