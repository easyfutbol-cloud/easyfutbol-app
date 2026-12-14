import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Pressable, ActivityIndicator, Image, Alert, Animated, Easing, useWindowDimensions, Share } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { api } from '../api/client';
import { resolveSocialAvatarUrl } from '../components/social/SocialComponents';
import { avatarSource } from '../utils/defaultAvatar';
import EquippedPlayerCard from '../components/profile/EquippedPlayerCard';
import { CARD_RATIO } from '../components/profile/PlayerCard';
import LineupPitch, { TEMPLATE_ASPECT_RATIO } from '../components/weeklyLineup/LineupPitch';
import { useReduceMotion } from '../components/profile/legendMotion';

// Se vota de atrás hacia delante, una posición por pantalla, y al final se ve tu 8.
const POSITIONS = ['portero', 'defensa', 'centrocampista', 'delantero'];
const DEFAULT_LIMITS = { portero: 1, defensa: 3, centrocampista: 2, delantero: 2 };
const STEP_LABELS = { portero: 'Portero', defensa: 'Defensas', centrocampista: 'Medios', delantero: 'Delanteros' };
const SHORT = { portero: 'POR', defensa: 'DEF', centrocampista: 'MED', delantero: 'DEL' };
const SUMMARY_STEP = POSITIONS.length;

function stepTitle(position, limit) {
  if (position === 'portero') return limit === 1 ? 'Elige a tu portero' : `Elige a tus ${limit} porteros`;
  const plural = { defensa: 'defensas', centrocampista: 'centrocampistas', delantero: 'delanteros' }[position];
  const singular = { defensa: 'defensa', centrocampista: 'centrocampista', delantero: 'delantero' }[position];
  return limit === 1 ? `Elige a tu ${singular}` : `Elige a tus ${limit} ${plural}`;
}

/** Cada carta entra con un pequeño salto, una detrás de otra. */
function CandidateCard({ candidate, index, width, selected, dimmed, busy, onPress, reduceMotion }) {
  const enter = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const pick = useRef(new Animated.Value(selected ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(enter, { toValue: 1, duration: 380, delay: 120 + index * 80, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [enter, index, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) { pick.setValue(selected ? 1 : 0); return; }
    Animated.spring(pick, { toValue: selected ? 1 : 0, friction: 5, tension: 140, useNativeDriver: true }).start();
  }, [pick, selected, reduceMotion]);

  const scale = Animated.multiply(
    enter.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
    pick.interpolate({ inputRange: [0, 1], outputRange: [dimmed ? 0.93 : 1, 1.04] })
  );
  const height = width * CARD_RATIO;

  return (
    <Animated.View style={{ width, opacity: Animated.multiply(enter, dimmed ? 0.5 : 1), transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }, { scale }] }}>
      <Pressable
        onPress={onPress}
        disabled={busy}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={`${candidate.name}${selected ? ', votado' : ''}`}
      >
        {candidate.card ? (
          <EquippedPlayerCard
            equippedKey={candidate.equipped_card_key}
            card={candidate.card}
            name={candidate.name}
            nickname={candidate.nickname}
            avatarUrl={candidate.avatar_url}
            subtitle={candidate.location}
            nameColor={candidate.is_plus ? '#F4C95D' : undefined}
            width={width}
          />
        ) : (
          // Sin carta (backend antiguo): la foto en un hueco del mismo tamaño.
          <View style={[styles.fallbackCard, { width, height }]}>
            <Image source={avatarSource(resolveSocialAvatarUrl(candidate.avatar_url))} style={{ width: width * 0.52, height: width * 0.52, borderRadius: width * 0.26 }} />
            <Text style={[styles.fallbackName, candidate.is_plus && styles.plusName]} numberOfLines={2}>{candidate.name}</Text>
            {candidate.location ? <Text style={styles.fallbackLocation}>{candidate.location}</Text> : null}
          </View>
        )}
        {selected ? (
          <View style={styles.checkBadge}><Ionicons name="checkmark" size={20} color="#fff" /></View>
        ) : null}
        <View style={[styles.votePill, selected && styles.votePillOn]}>
          {busy ? <ActivityIndicator size="small" color={selected ? '#fff' : '#ff5a00'} /> : (
            <Text style={[styles.votePillText, selected && styles.votePillTextOn]}>{selected ? '✓ Tu voto' : 'Votar'}</Text>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function WeeklyLineupVoteScreen({ navigation }) {
  const { width: screenWidth } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [loading, setLoading] = useState(true);
  const [poll, setPoll] = useState(null);
  const [candidates, setCandidates] = useState(null);
  const [myVotes, setMyVotes] = useState({});
  const [limits, setLimits] = useState(DEFAULT_LIMITS);
  const [votingKey, setVotingKey] = useState(null);
  const [nomination, setNomination] = useState(null);
  const [step, setStep] = useState(0);
  const [pitchWidth, setPitchWidth] = useState(0);
  const [sharing, setSharing] = useState(false);
  const transition = useRef(new Animated.Value(1)).current;
  const direction = useRef(1);
  const advanceTimer = useRef(null);
  const scrollRef = useRef(null);
  const pitchRef = useRef(null);
  const firstLoad = useRef(true);

  const limitOf = useCallback((position) => limits[position] ?? DEFAULT_LIMITS[position], [limits]);

  const fetchCurrent = useCallback(async () => {
    try {
      setLoading(firstLoad.current);
      const res = await api.get('/weekly-lineup/current');
      const votes = res.data?.my_votes || {};
      const posLimits = res.data?.position_limits || DEFAULT_LIMITS;
      setPoll(res.data?.poll || null);
      setCandidates(res.data?.candidates || null);
      setMyVotes(votes);
      setLimits(posLimits);
      setNomination(res.data?.my_nomination || null);
      // Si ya tenía su 8 completo, entra directamente a verlo.
      if (firstLoad.current) {
        const complete = POSITIONS.every((p) => (votes[p] || []).length >= (posLimits[p] ?? DEFAULT_LIMITS[p]) || !(res.data?.candidates?.[p] || []).length);
        setStep(complete ? SUMMARY_STEP : 0);
      }
      firstLoad.current = false;
    } catch (e) {
      Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudo cargar la votación');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchCurrent(); }, [fetchCurrent]));
  useEffect(() => () => clearTimeout(advanceTimer.current), []);

  const goTo = useCallback((next) => {
    clearTimeout(advanceTimer.current);
    if (next === step) return;
    direction.current = next > step ? 1 : -1;
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });
    if (reduceMotion) { setStep(next); return; }
    Animated.timing(transition, { toValue: 0, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      setStep(next);
      Animated.timing(transition, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
  }, [step, reduceMotion, transition]);

  const toggleVote = async (position, candidate) => {
    const current = myVotes[position] || [];
    const alreadySelected = current.includes(candidate.id);
    const limit = limitOf(position);

    if (!alreadySelected && current.length >= limit) {
      if (limit !== 1) {
        Alert.alert(`Ya tienes tus ${limit}`, 'Quita uno tocando su carta para cambiarlo.');
        return;
      }
      // Con un solo hueco (portero) tocar otra carta cambia el voto.
      const key = `${position}-${candidate.id}`;
      setMyVotes((prev) => ({ ...prev, [position]: [candidate.id] }));
      try {
        setVotingKey(key);
        await api.post('/weekly-lineup/vote/toggle', { position, candidate_id: current[0] });
        await api.post('/weekly-lineup/vote/toggle', { position, candidate_id: candidate.id });
        clearTimeout(advanceTimer.current);
        advanceTimer.current = setTimeout(() => goTo(POSITIONS.indexOf(position) + 1), 650);
      } catch (e) {
        fetchCurrent();
        Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudo cambiar el voto');
      } finally {
        setVotingKey(null);
      }
      return;
    }

    const next = alreadySelected ? current.filter((id) => id !== candidate.id) : [...current, candidate.id];
    const key = `${position}-${candidate.id}`;
    setMyVotes((prev) => ({ ...prev, [position]: next }));
    try {
      setVotingKey(key);
      await api.post('/weekly-lineup/vote/toggle', { position, candidate_id: candidate.id });
      // Completa la posición → pasa sola a la siguiente.
      if (!alreadySelected && next.length === limit) {
        clearTimeout(advanceTimer.current);
        advanceTimer.current = setTimeout(() => goTo(POSITIONS.indexOf(position) + 1), 650);
      }
    } catch (e) {
      setMyVotes((prev) => ({ ...prev, [position]: current }));
      Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudo registrar el voto');
    } finally {
      setVotingKey(null);
    }
  };

  // Tu 8: los candidatos que has votado, en el orden en que los elegiste.
  const myLineup = useMemo(() => Object.fromEntries(POSITIONS.map((position) => {
    const byId = new Map((candidates?.[position] || []).map((c) => [c.id, c]));
    return [position, (myVotes[position] || []).map((id) => byId.get(id)).filter(Boolean)];
  })), [candidates, myVotes]);

  const shareMine = async () => {
    try {
      setSharing(true);
      if (pitchRef.current && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(pitchRef, { format: 'png', quality: 0.95 });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartir mi 8 de la semana' });
        return;
      }
      const names = POSITIONS.map((p) => `${STEP_LABELS[p]}: ${myLineup[p].map((c) => c.name).join(', ') || '—'}`);
      await Share.share({ message: ['⚽ Mi 8 de la semana', '', ...names, '', 'Vota el tuyo en la app EasyFutbol'].join('\n') });
    } catch {
      // cancelado
    } finally {
      setSharing(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color="#ff5a00" />
        <Text style={styles.loadingText}>Cargando votación...</Text>
      </View>
    );
  }

  if (!poll) {
    return (
      <View style={styles.centeredContainer}>
        <TouchableOpacity style={styles.backRowFloating} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Ionicons name="football-outline" size={40} color="#444" />
        <Text style={styles.emptyTitle}>No hay votación abierta</Text>
        <Text style={styles.emptySubtitle}>Vuelve a mirar los lunes a las 19:00, cuando se abre la votación.</Text>
        <TouchableOpacity style={styles.resultLink} onPress={() => navigation.navigate('WeeklyLineupResult')}>
          <Text style={styles.resultLinkText}>Ver el último 8 ganador →</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isSummary = step === SUMMARY_STEP;
  const position = POSITIONS[step];
  const options = isSummary ? [] : candidates?.[position] || [];
  const selectedIds = isSummary ? [] : myVotes[position] || [];
  const limit = isSummary ? 0 : limitOf(position);
  const full = selectedIds.length >= limit;
  const cardWidth = Math.min(200, (screenWidth - 32 - 16) / 2);

  const animatedStep = {
    opacity: transition,
    transform: [{ translateX: transition.interpolate({ inputRange: [0, 1], outputRange: [direction.current * 46, 0] }) }],
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backRow} onPress={() => (step > 0 && !isSummary ? goTo(step - 1) : navigation.goBack())} accessibilityRole="button">
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>{step > 0 && !isSummary ? 'Anterior' : 'Volver'}</Text>
        </TouchableOpacity>
        {/* Progreso: una pestaña por posición y tu 8 al final. */}
        <View style={styles.progress}>
          {POSITIONS.map((p, i) => {
            const done = (myVotes[p] || []).length >= limitOf(p);
            const active = i === step;
            return (
              <TouchableOpacity key={p} style={[styles.progressChip, done && styles.progressChipDone, active && styles.progressChipActive]} onPress={() => goTo(i)} accessibilityRole="button" accessibilityLabel={STEP_LABELS[p]}>
                {done && !active ? <Ionicons name="checkmark" size={11} color="#ff8c4d" /> : null}
                <Text style={[styles.progressText, (active || done) && styles.progressTextOn]}>{SHORT[p]}</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity style={[styles.progressChip, isSummary && styles.progressChipActive]} onPress={() => goTo(SUMMARY_STEP)} accessibilityRole="button" accessibilityLabel="Tu 8">
            <Ionicons name="football" size={12} color={isSummary ? '#fff' : '#777'} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View style={animatedStep}>
          {isSummary ? (
            <>
              <Text style={styles.kicker}>EL 8 DE LA SEMANA</Text>
              <Text style={styles.screenTitle}>Tu alineación</Text>
              <Text style={styles.screenSubtitle}>Así queda tu 8 con tus votos. Puedes cambiarlo hasta el miércoles a las 19:00.</Text>
              <View ref={pitchRef} collapsable={false} style={styles.pitch} onLayout={(e) => setPitchWidth(e.nativeEvent.layout.width)}>
                <LineupPitch key={`pitch-${step}`} lineup={myLineup} containerWidth={pitchWidth} />
              </View>
              <Text style={styles.changeLabel}>Cambiar votos</Text>
              <View style={styles.changeRow}>
                {POSITIONS.map((p, i) => (
                  <TouchableOpacity key={p} style={styles.changeChip} onPress={() => goTo(i)} accessibilityRole="button">
                    <Text style={styles.changeChipText}>{STEP_LABELS[p]}</Text>
                    <Text style={styles.changeChipCount}>{(myVotes[p] || []).length}/{limitOf(p)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {nomination ? (
                <TouchableOpacity style={styles.nomineeBanner} onPress={() => navigation.navigate('WeeklyLineupNominee')} activeOpacity={0.85} accessibilityRole="button">
                  <Ionicons name="star" size={22} color="#ff5a00" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nomineeTitle}>¡Estás nominado a {nomination.position_label.toLowerCase()}!</Text>
                    <Text style={styles.nomineeText}>Tu vídeo para pedir el voto ya está listo</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#ff8c4d" />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.resultButton} onPress={() => navigation.navigate('WeeklyLineupResult')}>
                <Text style={styles.resultButtonText}>Ver el último 8 ganador</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.kicker}>PASO {step + 1} DE {POSITIONS.length}</Text>
              <Text style={styles.screenTitle}>{stepTitle(position, limit)}</Text>
              <Text style={styles.screenSubtitle}>
                Toca una carta para votarla · <Text style={styles.countInline}>{selectedIds.length}/{limit}</Text>
              </Text>
              {step === 0 && nomination ? (
                <TouchableOpacity style={styles.nomineeBanner} onPress={() => navigation.navigate('WeeklyLineupNominee')} activeOpacity={0.85} accessibilityRole="button">
                  <Ionicons name="star" size={22} color="#ff5a00" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nomineeTitle}>¡Estás nominado a {nomination.position_label.toLowerCase()}!</Text>
                    <Text style={styles.nomineeText}>Tu vídeo para pedir el voto ya está listo</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#ff8c4d" />
                </TouchableOpacity>
              ) : null}
              {options.length === 0 ? (
                <Text style={styles.noCandidates}>Sin candidatos esta semana en esta posición.</Text>
              ) : (
                <View style={[styles.grid, options.length === 1 && { justifyContent: 'center' }]}>
                  {options.map((candidate, index) => {
                    const selected = selectedIds.includes(candidate.id);
                    return (
                      <CandidateCard
                        key={`${step}-${candidate.id}`}
                        candidate={candidate}
                        index={index}
                        width={cardWidth}
                        selected={selected}
                        dimmed={full && !selected}
                        busy={votingKey === `${position}-${candidate.id}`}
                        reduceMotion={reduceMotion}
                        onPress={() => toggleVote(position, candidate)}
                      />
                    );
                  })}
                </View>
              )}
            </>
          )}
        </Animated.View>
      </ScrollView>

      <View style={styles.bottomBar}>
        {isSummary ? (
          <TouchableOpacity style={styles.primaryButton} onPress={shareMine} disabled={sharing} accessibilityRole="button">
            {sharing ? <ActivityIndicator color="#fff" /> : (
              <>
                <Ionicons name="share-outline" size={18} color="#fff" />
                <Text style={styles.primaryButtonText}>Compartir mi 8</Text>
              </>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.primaryButton, !full && options.length > 0 && styles.secondaryButton]} onPress={() => goTo(step + 1)} accessibilityRole="button">
            <Text style={[styles.primaryButtonText, !full && options.length > 0 && styles.secondaryButtonText]}>
              {step === POSITIONS.length - 1 ? 'Ver mi 8' : `Siguiente: ${STEP_LABELS[POSITIONS[step + 1]]}`}
            </Text>
            <Ionicons name="arrow-forward" size={18} color={!full && options.length > 0 ? '#ff8c4d' : '#fff'} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  content: { paddingHorizontal: 16, paddingBottom: 30 },
  centeredContainer: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  loadingText: { marginTop: 12, color: '#fff', fontSize: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  backRowFloating: { position: 'absolute', top: 16, left: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { color: '#ccc', fontSize: 13, fontWeight: '700' },
  progress: { flexDirection: 'row', gap: 5 },
  progressChip: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, height: 26, borderRadius: 13, backgroundColor: '#141414', borderWidth: 1, borderColor: '#262626', justifyContent: 'center' },
  progressChipDone: { borderColor: 'rgba(255,90,0,0.45)', backgroundColor: 'rgba(255,90,0,0.08)' },
  progressChipActive: { backgroundColor: '#ff5a00', borderColor: '#ff5a00' },
  progressText: { color: '#777', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  progressTextOn: { color: '#fff' },
  emptyTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  emptySubtitle: { color: '#888', fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 19 },
  resultLink: { marginTop: 20 },
  resultLinkText: { color: '#ff8c4d', fontSize: 13, fontWeight: '700' },
  kicker: { color: '#ff5a00', fontSize: 12, fontWeight: '900', letterSpacing: 2.5, marginTop: 6 },
  screenTitle: { color: '#fff', fontSize: 28, fontWeight: '900', marginTop: 4 },
  screenSubtitle: { color: '#999', fontSize: 13, marginTop: 6, marginBottom: 18, lineHeight: 19 },
  countInline: { color: '#ff8c4d', fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 22 },
  fallbackCard: { borderRadius: 18, backgroundColor: '#161616', borderWidth: 1, borderColor: '#2a2a2a', alignItems: 'center', justifyContent: 'center', padding: 12 },
  fallbackName: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 12, textAlign: 'center' },
  fallbackLocation: { color: '#888', fontSize: 11, fontWeight: '700', marginTop: 3 },
  plusName: { color: '#F4C95D' },
  checkBadge: { position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: 16, backgroundColor: '#ff5a00', borderWidth: 2, borderColor: '#000', alignItems: 'center', justifyContent: 'center' },
  votePill: { alignSelf: 'center', marginTop: 10, minWidth: 108, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: '#ff5a00', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  votePillOn: { backgroundColor: '#ff5a00' },
  votePillText: { color: '#ff8c4d', fontSize: 13, fontWeight: '900' },
  votePillTextOn: { color: '#fff' },
  noCandidates: { color: '#666', fontSize: 13, textAlign: 'center', marginTop: 30 },
  nomineeBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,90,0,0.1)', borderWidth: 1, borderColor: '#ff5a00', borderRadius: 14, padding: 13, marginBottom: 18, marginTop: 4 },
  nomineeTitle: { color: '#fff', fontSize: 14, fontWeight: '800' },
  nomineeText: { color: '#ffb488', fontSize: 12, fontWeight: '600', marginTop: 2 },
  pitch: { width: '100%', aspectRatio: TEMPLATE_ASPECT_RATIO, borderRadius: 16, overflow: 'hidden', backgroundColor: '#c1410a' },
  changeLabel: { color: '#888', fontSize: 12, fontWeight: '800', marginTop: 18, marginBottom: 8, letterSpacing: 0.5 },
  changeRow: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  changeChip: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 12, backgroundColor: '#121212', borderWidth: 1, borderColor: '#262626' },
  changeChipText: { color: '#eee', fontSize: 12, fontWeight: '800' },
  changeChipCount: { color: '#ff8c4d', fontSize: 11, fontWeight: '800', marginTop: 2 },
  resultButton: { alignItems: 'center', paddingVertical: 12 },
  resultButtonText: { color: '#ff8c4d', fontSize: 13, fontWeight: '700' },
  bottomBar: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 26, borderTopWidth: 1, borderTopColor: '#141414', backgroundColor: '#000' },
  primaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#ff5a00', borderRadius: 14, height: 52 },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  secondaryButton: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#333' },
  secondaryButtonText: { color: '#ff8c4d' },
});
