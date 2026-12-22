import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import PlayerReport from '../components/plus/PlayerReport';
import ReportTeaser from '../components/plus/ReportTeaser';
import { PLUS } from '../components/plus/plusTheme';
import { layout, spacing } from '../theme';
import { goBackOrFallback } from '../utils/navigation';

// route.params.month: el mes del aviso mensual ("2026-12"). Sin él, el último jugado.
export default function PlusReportScreen({ navigation, route }) {
  const [report, setReport] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | error
  const [month, setMonth] = useState(route.params?.month || null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/plus/report');
      setReport(data?.data || null);
      setState(data?.data ? 'ready' : 'error');
    } catch {
      setState((current) => (current === 'ready' ? current : 'error'));
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={PLUS.accent} />}>
      <TouchableOpacity style={styles.back} onPress={() => goBackOrFallback(navigation, 'Plus')} accessibilityRole="button">
        <Ionicons name="arrow-back" size={20} color="#fff" /><Text style={styles.backText}>Volver</Text>
      </TouchableOpacity>
      <Text style={styles.title} accessibilityRole="header">Informe del jugador</Text>
      <View style={{ marginTop: 18 }}>
        {state === 'loading' ? <ActivityIndicator color={PLUS.accent} style={{ marginTop: 40 }} /> : null}
        {state === 'error' ? (
          <View style={{ alignItems: 'center', marginTop: 40 }}>
            <Text style={styles.error}>No se pudo cargar tu informe.</Text>
            <TouchableOpacity onPress={() => { setState('loading'); load(); }} style={styles.retry} accessibilityRole="button"><Text style={styles.retryText}>Reintentar</Text></TouchableOpacity>
          </View>
        ) : null}
        {state === 'ready' && report.locked ? <ReportTeaser teaser={report.teaser} onPress={() => navigation.navigate('Plus')} /> : null}
        {state === 'ready' && !report.locked ? (
          <PlayerReport report={report} month={month} onMonth={setMonth}
            onOpenMatch={(matchId) => navigation.navigate('PostMatchSummary', { matchId })}
            onOpenPlayer={(userId) => navigation.navigate('PlayerSocialProfile', { userId })} />
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', padding: layout.screenPadding, paddingBottom: spacing(8) },
  back: { minHeight: 44, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6 },
  backText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  title: { color: '#fff', fontSize: 30, fontWeight: '900', marginTop: 6 },
  error: { color: PLUS.muted, fontSize: 15 },
  retry: { minHeight: 48, paddingHorizontal: 24, justifyContent: 'center' },
  retryText: { color: PLUS.accent, fontSize: 16, fontWeight: '900' },
});
