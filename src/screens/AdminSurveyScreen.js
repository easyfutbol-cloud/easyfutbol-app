import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Switch, Alert, Share,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';

const SURVEY_KEY = 'comunidad_vll_2026';

const fmtDateTime = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('es-ES', {
    timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
};
const fmtPct = (value) => `${String(value).replace('.', ',')}%`;

function Bar({ label, count, pct, max }) {
  return (
    <View style={styles.barBlock}>
      <View style={styles.barHead}>
        <Text style={styles.barLabel}>{label}</Text>
        <Text style={styles.barCount}>{count} · {fmtPct(pct)}</Text>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${max ? (count / max) * 100 : 0}%` }]} />
      </View>
    </View>
  );
}

// Encuesta anónima de la comunidad de Valladolid: encender/apagar y resultados.
// Las respuestas no llevan ningún dato del jugador.
export default function AdminSurveyScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get(`/admin/surveys/${SURVEY_KEY}/results`);
      setData(res.data);
      setError(null);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudieron cargar los resultados.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const setActive = useCallback((active) => {
    const apply = async () => {
      setSaving(true);
      try {
        await api.patch(`/admin/surveys/${SURVEY_KEY}`, { active, hours: 72 });
        await load(true);
      } catch (e) {
        Alert.alert('Encuesta', e?.response?.data?.msg || 'No se pudo actualizar.');
      } finally {
        setSaving(false);
      }
    };
    if (active) {
      Alert.alert(
        'Activar encuesta',
        'Se mostrará a los jugadores de Valladolid durante 72 horas desde ahora.',
        [{ text: 'Cancelar', style: 'cancel' }, { text: 'Activar', onPress: apply }]
      );
    } else {
      apply();
    }
  }, [load]);

  const shareCsv = useCallback(() => {
    if (!data?.csv) return;
    Share.share({ title: 'Resultados de la encuesta', message: data.csv }).catch(() => {});
  }, [data]);

  const survey = data?.survey;
  const statusLabel = !survey ? '' : survey.is_open ? 'Visible ahora' : survey.is_active ? 'Activa, fuera de fechas' : 'Desactivada';

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} tintColor="#ff5a00" />}
      >
        <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Encuesta</Text>
        <Text style={styles.screenSubtitle}>Encuesta anónima para jugadores con Valladolid como sede. Las respuestas no guardan quién las dio.</Text>

        {loading ? <ActivityIndicator size="large" color="#ff5a00" style={{ marginTop: 40 }} /> : null}
        {!loading && error ? <Text style={styles.error}>{error}</Text> : null}

        {!loading && data ? (
          <>
            <View style={styles.card}>
              <View style={styles.titleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{statusLabel}</Text>
                  <Text style={styles.meta}>Desde {fmtDateTime(survey.starts_at)} hasta {fmtDateTime(survey.ends_at)}</Text>
                </View>
                {saving ? <ActivityIndicator color="#ff5a00" /> : (
                  <Switch
                    value={survey.is_active}
                    onValueChange={setActive}
                    trackColor={{ true: '#ff5a00', false: '#333' }}
                    thumbColor="#fff"
                  />
                )}
              </View>
              <Text style={styles.note}>Al activarla se abre una ventana de 72 horas desde ese momento. Cada jugador la ve una sola vez.</Text>
            </View>

            <View style={styles.card}>
              <View style={styles.statsRow}>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{data.total}</Text>
                  <Text style={styles.statLabel}>Respuestas</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{data.seen}</Text>
                  <Text style={styles.statLabel}>La han visto</Text>
                </View>
              </View>
            </View>

            {data.questions.map((question) => {
              const max = Math.max(1, ...question.options.map((o) => o.count));
              return (
                <View key={question.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{question.label}</Text>
                  {question.options.map((option) => (
                    <Bar key={option.id} label={option.label} count={option.count} pct={option.pct} max={max} />
                  ))}
                </View>
              );
            })}

            <Text style={styles.section}>Cruce de las dos preguntas</Text>
            <View style={styles.card}>
              <View style={styles.crossRow}>
                <Text style={[styles.crossHead, styles.crossFirst]} />
                {data.cross.cols.map((col) => <Text key={col.id} style={styles.crossHead}>{col.label}</Text>)}
              </View>
              {data.cross.rows.map((row, i) => (
                <View key={row.id} style={styles.crossRow}>
                  <Text style={[styles.crossLabel, styles.crossFirst]}>{row.label}</Text>
                  {data.cross.cells[i].map((value, j) => (
                    <Text key={data.cross.cols[j].id} style={[styles.crossCell, value > 0 && styles.crossCellOn]}>{value}</Text>
                  ))}
                </View>
              ))}
              <Text style={styles.note}>Filas: afición. Columnas: veces en el estadio esta temporada.</Text>
            </View>

            <TouchableOpacity style={styles.primaryButton} onPress={shareCsv}>
              <Ionicons name="share-outline" size={18} color="#fff" />
              <Text style={styles.primaryButtonText}>Compartir CSV</Text>
            </TouchableOpacity>
          </>
        ) : null}
      </ScrollView>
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
  error: { color: '#ff6b6b', marginTop: 20 },
  section: { color: '#fff', fontSize: 17, fontWeight: '900', marginTop: 8, marginBottom: 10 },
  card: { backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 16, borderWidth: 1, borderColor: '#262626', padding: 14, marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { color: '#fff', fontSize: 14, fontWeight: '800' },
  meta: { color: '#888', fontSize: 12, marginTop: 4 },
  note: { color: '#888', fontSize: 12, lineHeight: 17, marginTop: 10 },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1 },
  statValue: { color: '#fff', fontSize: 22, fontWeight: '900' },
  statLabel: { color: '#ccc', fontSize: 11, fontWeight: '700', marginTop: 2 },
  barBlock: { marginTop: 10 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  barLabel: { color: '#ccc', fontSize: 12, flex: 1 },
  barCount: { color: '#fff', fontSize: 12, fontWeight: '800' },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: '#222', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#ff5a00' },
  crossRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#1f1f1f' },
  crossFirst: { flex: 1.6, textAlign: 'left' },
  crossHead: { flex: 1, color: '#888', fontSize: 10, fontWeight: '800', textAlign: 'center' },
  crossLabel: { color: '#ccc', fontSize: 11 },
  crossCell: { flex: 1, color: '#555', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  crossCellOn: { color: '#fff' },
  primaryButton: { marginTop: 8, minHeight: 48, borderRadius: 14, backgroundColor: '#ff5a00', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
