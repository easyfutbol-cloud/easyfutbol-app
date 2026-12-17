import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';

const fmtWhen = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

function ErrorCard({ item, resolvedView, onToggle }) {
  const [open, setOpen] = useState(false);
  const where = [
    item.source === 'server' ? 'Servidor' : item.platform === 'ios' ? 'iPhone' : item.platform === 'android' ? 'Android' : 'App',
    item.screen,
    item.app_version ? `v${item.app_version}` : null,
  ].filter(Boolean).join(' · ');
  return (
    <View style={styles.card}>
      <TouchableOpacity onPress={() => setOpen((v) => !v)} activeOpacity={0.8} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${item.name}: ${item.message}`}>
        <View style={styles.cardTop}>
          {item.is_fatal ? <View style={styles.fatal}><Text style={styles.fatalText}>Cierra la app</Text></View> : null}
          <Text style={styles.count}>{item.occurrences}×</Text>
        </View>
        <Text style={styles.message} numberOfLines={open ? undefined : 3}>{item.name}: {item.message}</Text>
        <Text style={styles.meta}>{where}</Text>
        <Text style={styles.meta}>Última vez {fmtWhen(item.last_seen_at)} · desde {fmtWhen(item.first_seen_at)}{item.last_user_id ? ` · usuario ${item.last_user_id}` : ''}</Text>
      </TouchableOpacity>
      {open && item.stack ? <Text style={styles.stack} selectable>{item.stack}</Text> : null}
      <TouchableOpacity style={styles.action} onPress={() => onToggle(item)} accessibilityRole="button">
        <Ionicons name={resolvedView ? 'refresh' : 'checkmark-circle-outline'} size={16} color="#FF5A00" />
        <Text style={styles.actionText}>{resolvedView ? 'Reabrir' : 'Marcar como arreglado'}</Text>
      </TouchableOpacity>
    </View>
  );
}

// Errores que han pasado en los móviles (y en el servidor), agrupados por tipo.
// "Arreglado" lo quita de la lista; si vuelve a pasar, reaparece solo.
export default function AdminAppErrorsScreen({ navigation }) {
  const [status, setStatus] = useState('open');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async (view, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/admin/app-errors', { params: { status: view } });
      setData(res.data);
      setError(null);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudieron cargar los errores.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(status); }, [load, status]));

  const toggle = async (item) => {
    try {
      await api.post(`/admin/app-errors/${item.id}/resolve`, { resolved: status === 'open' });
      load(status, true);
    } catch {
      Alert.alert('No se pudo actualizar', 'Inténtalo de nuevo.');
    }
  };

  const items = data?.data || [];

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(status, true); }} tintColor="#ff5a00" />}
      >
        <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Volver">
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Errores de la app</Text>
        <Text style={styles.screenSubtitle}>
          Fallos que han tenido los jugadores, agrupados.{data?.summary ? ` ${data.summary.open} abiertos · ${data.summary.last24h} en las últimas 24 h.` : ''}
        </Text>

        <View style={styles.tabs}>
          {[['open', 'Abiertos'], ['resolved', 'Arreglados']].map(([value, label]) => (
            <TouchableOpacity key={value} style={[styles.tab, status === value && styles.tabActive]} onPress={() => setStatus(value)} accessibilityRole="tab" accessibilityState={{ selected: status === value }}>
              <Text style={[styles.tabText, status === value && styles.tabTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? <ActivityIndicator size="large" color="#ff5a00" style={{ marginTop: 40 }} /> : null}
        {!loading && error ? <Text style={styles.error}>{error}</Text> : null}
        {!loading && !error && !items.length ? (
          <Text style={styles.empty}>{status === 'open' ? 'Sin errores abiertos. 🎉' : 'Nada marcado como arreglado todavía.'}</Text>
        ) : null}
        {!loading ? items.map((item) => <ErrorCard key={item.id} item={item} resolvedView={status === 'resolved'} onToggle={toggle} />) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 48 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, minHeight: 32 },
  backText: { color: '#ccc', fontSize: 13, fontWeight: '700' },
  screenTitle: { color: '#fff', fontSize: 24, fontWeight: '900' },
  screenSubtitle: { color: '#999', fontSize: 13, marginTop: 4, marginBottom: 16 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#141414', borderWidth: 1, borderColor: '#262626' },
  tabActive: { backgroundColor: '#ff5a00', borderColor: '#ff5a00' },
  tabText: { color: '#ccc', fontSize: 12, fontWeight: '800' },
  tabTextActive: { color: '#000' },
  error: { color: '#ff6b6b', marginTop: 20 },
  empty: { color: '#888', marginTop: 24, textAlign: 'center' },
  card: { backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 16, borderWidth: 1, borderColor: '#262626', padding: 14, marginBottom: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  fatal: { backgroundColor: 'rgba(229,72,77,.18)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  fatalText: { color: '#ff7b7f', fontSize: 11, fontWeight: '800' },
  count: { color: '#ff7a32', fontSize: 13, fontWeight: '900', marginLeft: 'auto' },
  message: { color: '#fff', fontSize: 14, fontWeight: '700', lineHeight: 19 },
  meta: { color: '#888', fontSize: 12, marginTop: 4 },
  stack: { color: '#aaa', fontSize: 11, fontFamily: 'Courier', marginTop: 10, backgroundColor: '#0a0a0a', padding: 10, borderRadius: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, minHeight: 32 },
  actionText: { color: '#FF5A00', fontSize: 13, fontWeight: '800' },
});
