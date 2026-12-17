import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Image,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import { avatarSource } from '../utils/defaultAvatar';
import { eventTimeLabel, formatClockTime, minuteSinceStart, withClockTime } from '../utils/matchEventTime';

const TYPE_LABEL = { goal: 'Gol', save: 'Parada', mvp: 'MVP' };
const TYPE_ICON = { goal: 'football', save: 'hand-left', mvp: 'star' };

// Orden cronológico; los eventos antiguos sin hora real se quedan con su minuto.
function compareEvents(a, b) {
  return (a.minute ?? -1) - (b.minute ?? -1)
    || new Date(a.occurred_at || 0).getTime() - new Date(b.occurred_at || 0).getTime()
    || a.id - b.id;
}

function PlayerRow({ player, onPress }) {
  return (
    <TouchableOpacity style={styles.playerRow} onPress={() => onPress(player)} activeOpacity={0.75}>
      <Image source={avatarSource(player.avatar_url)} style={styles.playerAvatar} />
      <Text style={styles.playerName} numberOfLines={1}>{player.name}</Text>
      <Text style={styles.playerId}>#{player.user_id}</Text>
    </TouchableOpacity>
  );
}

export default function AdminMatchLiveScreen({ navigation, route }) {
  const matchId = route?.params?.matchId;
  const matchTitle = route?.params?.matchTitle || '';

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [matchStartsAt, setMatchStartsAt] = useState(null);

  const [roster, setRoster] = useState({ white: [], black: [] });

  // picker: { mode: 'goal-team'|'goal-scorer'|'goal-assist'|'save'|'mvp', occurredAt, team?, scorer? }
  // El gol cuenta para el equipo elegido al principio (team), no para el de la
  // convocatoria: a veces un jugador se cambia de equipo durante el partido.
  const [picker, setPicker] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // buscador de "otro jugador" (cualquiera de la app, esté o no apuntado a este partido)
  const [otherQuery, setOtherQuery] = useState('');
  const [otherResults, setOtherResults] = useState([]);
  const [searchingOther, setSearchingOther] = useState(false);

  // jugador sin cuenta en la app (solo nombre, no cuenta para el ranking ni puede ser MVP)
  const [guestName, setGuestName] = useState('');
  const [guestColor, setGuestColor] = useState(null);

  const [editingEvent, setEditingEvent] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [applyingResult, setApplyingResult] = useState(false);

  const allPlayers = useMemo(
    () => [
      ...roster.white.map((p) => ({ ...p, user_id: p.user_id, color: 'white' })),
      ...roster.black.map((p) => ({ ...p, user_id: p.user_id, color: 'black' })),
    ],
    [roster]
  );

  const fetchEvents = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(`/admin/matches/${matchId}/events`);
      setEvents(Array.isArray(res.data?.data) ? res.data.data : []);
      setMatchStartsAt(res.data?.match?.starts_at || null);
    } catch (e) {
      Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudieron cargar los eventos');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  const fetchRoster = useCallback(async () => {
    try {
      const res = await api.get(`/admin/matches/${matchId}/roster`);
      setRoster({ white: res.data?.white || [], black: res.data?.black || [] });
    } catch {
      // el picker de jugadores es opcional, no bloquea el resto
    }
  }, [matchId]);

  useFocusEffect(
    useCallback(() => {
      fetchEvents();
      fetchRoster();
    }, [fetchEvents, fetchRoster])
  );

  // --- flujo de registrar eventos con jugadores reales ---

  useEffect(() => {
    if (!picker || otherQuery.trim().length < 2) {
      setOtherResults([]);
      return;
    }
    let cancelled = false;
    setSearchingOther(true);
    const timeout = setTimeout(async () => {
      try {
        const res = await api.get(`/admin/matches/${matchId}/events/search-players`, { params: { q: otherQuery.trim() } });
        if (!cancelled) setOtherResults(Array.isArray(res.data?.data) ? res.data.data : []);
      } catch {
        if (!cancelled) setOtherResults([]);
      } finally {
        if (!cancelled) setSearchingOther(false);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [otherQuery, picker, matchId]);

  // jugadores que ya salen en la lista del roster, para no duplicarlos en la búsqueda
  const rosterIds = useMemo(() => new Set(allPlayers.map((p) => p.user_id)), [allPlayers]);
  const otherResultsFiltered = useMemo(
    () => otherResults.filter((r) => !rosterIds.has(r.id)),
    [otherResults, rosterIds]
  );

  const resetOtherSearch = () => {
    setOtherQuery('');
    setOtherResults([]);
  };

  const resetGuestForm = () => {
    setGuestName('');
    setGuestColor(null);
  };

  // La hora se captura al pulsar el botón, no al terminar de elegir jugador.
  const startGoalFlow = () => {
    resetOtherSearch();
    resetGuestForm();
    setPicker({ mode: 'goal-team', occurredAt: new Date().toISOString() });
  };

  const pickGoalTeam = (team) => {
    setGuestColor(team);
    setPicker((prev) => (prev ? { mode: 'goal-scorer', occurredAt: prev.occurredAt, team } : prev));
  };

  const startSaveFlow = () => {
    resetOtherSearch();
    resetGuestForm();
    setPicker({ mode: 'save', occurredAt: new Date().toISOString() });
  };

  const startMvpFlow = () => {
    resetOtherSearch();
    resetGuestForm();
    setPicker({ mode: 'mvp' });
  };

  const submitEvent = async (body) => {
    try {
      setSubmitting(true);
      // El minuto también viaja para que funcione con un backend que aún no guarde la hora.
      const minute = body.occurred_at ? minuteSinceStart(body.occurred_at, matchStartsAt) : null;
      const res = await api.post(`/admin/matches/${matchId}/events`, minute === null ? body : { ...body, minute });
      const created = res.data?.data;
      if (created) {
        setEvents((prev) => {
          const withoutOldMvp = created.type === 'mvp' ? prev.filter((e) => e.type !== 'mvp') : prev;
          return [...withoutOldMvp, created].sort(compareEvents);
        });
      }
      setPicker(null);
      resetOtherSearch();
      resetGuestForm();
    } catch (e) {
      Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudo registrar el evento');
    } finally {
      setSubmitting(false);
    }
  };

  // `player` es o bien alguien de la app ({ user_id, color }) o un invitado sin
  // cuenta ({ guestName, color }) añadido desde el formulario de abajo.
  const playerIdentity = (player) => (player.user_id ? { user_id: player.user_id } : { guest_name: player.guestName });
  const assistIdentity = (player) => (player.user_id ? { assist_user_id: player.user_id } : { assist_guest_name: player.guestName });

  const handlePickPlayer = (player) => {
    if (!picker) return;
    if (picker.mode === 'goal-scorer') {
      resetOtherSearch();
      resetGuestForm();
      setGuestColor(picker.team || null);
      setPicker({ mode: 'goal-assist', occurredAt: picker.occurredAt, team: picker.team, scorer: player });
      return;
    }
    if (picker.mode === 'goal-assist') {
      submitEvent({ type: 'goal', occurred_at: picker.occurredAt, ...playerIdentity(picker.scorer), ...assistIdentity(player), team_color: picker.team || picker.scorer.color });
      return;
    }
    if (picker.mode === 'save') {
      submitEvent({ type: 'save', occurred_at: picker.occurredAt, ...playerIdentity(player), team_color: player.color });
      return;
    }
    if (picker.mode === 'mvp') {
      submitEvent({ type: 'mvp', user_id: player.user_id, team_color: player.color });
    }
  };

  const skipAssist = () => {
    submitEvent({ type: 'goal', occurred_at: picker.occurredAt, ...playerIdentity(picker.scorer), team_color: picker.team || picker.scorer.color });
  };

  const toggleCandidate = async (event) => {
    try {
      const res = await api.put(`/admin/matches/${matchId}/events/${event.id}`, { is_candidate: event.is_candidate ? 0 : 1 });
      const updated = res.data?.data;
      if (updated) setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    } catch (e) {
      Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudo actualizar');
    }
  };

  const deleteEvent = (event) => {
    const message = event.type === 'mvp' ? `¿Quitar el MVP (${event.player_name})?` : `¿Borrar este ${TYPE_LABEL[event.type].toLowerCase()}?`;
    Alert.alert('Eliminar evento', message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/admin/matches/${matchId}/events/${event.id}`);
            setEvents((prev) => prev.filter((e) => e.id !== event.id));
          } catch (e) {
            Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudo eliminar');
          }
        },
      },
    ]);
  };

  const openEdit = (event) => {
    if (event.type === 'mvp') return; // el MVP se cambia eligiendo otro desde el botón MVP
    setEditingEvent({ ...event, timeInput: event.occurred_at ? formatClockTime(event.occurred_at) : String(event.minute ?? '') });
  };

  const saveEdit = async () => {
    if (!editingEvent) return;
    let body;
    if (editingEvent.occurred_at) {
      const occurredAt = withClockTime(editingEvent.occurred_at, editingEvent.timeInput);
      if (!occurredAt) return Alert.alert('Hora inválida', 'Escribe la hora así: 21:37.');
      body = { occurred_at: occurredAt.toISOString() };
    } else {
      const minute = Number(editingEvent.timeInput);
      if (!Number.isInteger(minute) || minute < 0) return Alert.alert('Minuto inválido', 'Escribe un minuto válido.');
      body = { minute };
    }
    try {
      setSavingEdit(true);
      const res = await api.put(`/admin/matches/${matchId}/events/${editingEvent.id}`, body);
      const updated = res.data?.data;
      if (updated) setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)).sort(compareEvents));
      setEditingEvent(null);
    } catch (e) {
      Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudo guardar');
    } finally {
      setSavingEdit(false);
    }
  };

  const applyResult = (winner) => {
    const labels = { white: 'ganan los blancos', black: 'ganan los negros', draw: 'empate' };
    Alert.alert('Aplicar resultado', `Se marcará "${labels[winner]}" en las estadísticas de todos los jugadores confirmados. ¿Continuar?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Aplicar',
        onPress: async () => {
          try {
            setApplyingResult(true);
            const res = await api.post(`/admin/matches/${matchId}/events/result`, { winner });
            Alert.alert('Listo', res.data?.msg || 'Resultado aplicado.');
          } catch (e) {
            Alert.alert('Error', e?.response?.data?.msg || e.message || 'No se pudo aplicar el resultado');
          } finally {
            setApplyingResult(false);
          }
        },
      },
    ]);
  };

  const mvpEvent = events.find((e) => e.type === 'mvp');
  const timelineEvents = events.filter((e) => e.type !== 'mvp');

  if (loading) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color="#ff5a00" />
        <Text style={styles.loadingText}>Cargando partido...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.screenTitle}>{matchTitle || 'Partido en directo'}</Text>

        <Text style={styles.timeHint}>Se guarda la hora real al pulsar GOL o PARADA. Luego puedes marcarlo con la estrella.</Text>

        <View style={styles.actionRow}>
          <TouchableOpacity style={[styles.actionButton, styles.goalButton]} onPress={startGoalFlow}>
            <Ionicons name="football" size={28} color="#fff" />
            <Text style={styles.actionButtonText}>GOL</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionButton, styles.saveButton]} onPress={startSaveFlow}>
            <Ionicons name="hand-left" size={28} color="#fff" />
            <Text style={styles.actionButtonText}>PARADA</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.mvpButton}>
          <TouchableOpacity style={styles.mvpButtonMain} onPress={startMvpFlow}>
            <Ionicons name="star" size={20} color="#f4c95d" />
            <Text style={styles.mvpButtonText}>
              {mvpEvent ? `MVP: ${mvpEvent.player_name}` : 'Marcar MVP del partido'}
            </Text>
            {!mvpEvent && <Ionicons name="chevron-forward" size={16} color="#888" />}
          </TouchableOpacity>
          {mvpEvent && (
            <TouchableOpacity style={styles.mvpDeleteButton} onPress={() => deleteEvent(mvpEvent)}>
              <Ionicons name="trash-outline" size={18} color="#888" />
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.sectionTitle}>Eventos registrados ({timelineEvents.length})</Text>

        {timelineEvents.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Todavía no hay goles ni paradas anotadas.</Text>
          </View>
        ) : (
          timelineEvents.map((event) => (
            <TouchableOpacity key={event.id} style={styles.eventRow} activeOpacity={0.85} onPress={() => openEdit(event)}>
              <View style={styles.eventMinuteBox}>
                <Text style={styles.eventMinuteText}>{eventTimeLabel(event)}</Text>
              </View>
              <Ionicons name={TYPE_ICON[event.type]} size={20} color={event.type === 'goal' ? '#ff8c4d' : '#4db1ff'} />
              <View style={styles.eventBody}>
                <Text style={styles.eventType}>{TYPE_LABEL[event.type]}</Text>
                <Text style={styles.eventPlayer}>
                  {event.player_name || 'Jugador'}{!event.user_id ? ' (invitado)' : ''}
                  {event.assist_name ? ` · asiste ${event.assist_name}${!event.assist_user_id ? ' (invitado)' : ''}` : ''}
                  {event.team_color ? ` · ${event.team_color === 'white' ? 'Blancos' : 'Negros'}` : ''}
                </Text>
              </View>
              <TouchableOpacity style={styles.starButton} onPress={() => toggleCandidate(event)}>
                <Ionicons name={event.is_candidate ? 'star' : 'star-outline'} size={22} color={event.is_candidate ? '#f4c95d' : '#666'} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteButton} onPress={() => deleteEvent(event)}>
                <Ionicons name="trash-outline" size={18} color="#888" />
              </TouchableOpacity>
            </TouchableOpacity>
          ))
        )}

        <Text style={styles.sectionTitle}>Resultado del partido</Text>
        <Text style={styles.resultHint}>Aplica el resultado final para completar el ranking (victorias/derrotas/empates).</Text>
        <View style={styles.resultRow}>
          <TouchableOpacity style={styles.resultButtonWhite} onPress={() => applyResult('white')} disabled={applyingResult}>
            <Text style={styles.resultButtonWhiteText}>Ganan blancos</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.resultButtonDraw} onPress={() => applyResult('draw')} disabled={applyingResult}>
            <Text style={styles.resultButtonDrawText}>Empate</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.resultButtonBlack} onPress={() => applyResult('black')} disabled={applyingResult}>
            <Text style={styles.resultButtonBlackText}>Ganan negros</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.summaryButton}
          onPress={() => navigation.navigate('AdminMatchSummary', { matchId, matchTitle })}
        >
          <Text style={styles.summaryButtonText}>Ver resumen para los recortes</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Selector de jugador: marcador, asistencia, portero de la parada, o MVP */}
      <Modal visible={!!picker} transparent animationType="slide" onRequestClose={() => setPicker(null)}>
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>
              {picker?.mode === 'goal-team' && '¿Qué equipo ha marcado?'}
              {picker?.mode === 'goal-scorer' && `¿Quién ha marcado? · Gol de ${picker.team === 'white' ? 'blancos' : 'negros'}`}
              {picker?.mode === 'goal-assist' && '¿Alguna asistencia?'}
              {picker?.mode === 'save' && '¿Quién ha parado?'}
              {picker?.mode === 'mvp' && '¿Quién es el MVP?'}
            </Text>
            {picker?.occurredAt ? <Text style={styles.pickerTime}>Hora: {formatClockTime(picker.occurredAt)}</Text> : null}

            {picker?.mode === 'goal-assist' && (
              <TouchableOpacity style={styles.skipAssistButton} onPress={skipAssist} disabled={submitting}>
                <Text style={styles.skipAssistButtonText}>Sin asistencia</Text>
              </TouchableOpacity>
            )}

            {picker?.mode === 'goal-team' ? (
              <View style={styles.teamChoiceRow}>
                <TouchableOpacity style={[styles.resultButtonWhite, styles.teamChoice]} onPress={() => pickGoalTeam('white')} accessibilityRole="button" accessibilityLabel="Gol de blancos">
                  <Text style={[styles.resultButtonWhiteText, styles.teamChoiceText]}>Blancos</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.resultButtonBlack, styles.teamChoice]} onPress={() => pickGoalTeam('black')} accessibilityRole="button" accessibilityLabel="Gol de negros">
                  <Text style={[styles.resultButtonBlackText, styles.teamChoiceText]}>Negros</Text>
                </TouchableOpacity>
              </View>
            ) : submitting ? (
              <ActivityIndicator color="#ff5a00" style={{ marginVertical: 20 }} />
            ) : (
              <ScrollView style={styles.pickerList}>
                {/* En un gol, primero el equipo que ha marcado; el otro debajo por si alguien se cambió. */}
                {(picker?.team === 'black' ? ['black', 'white'] : ['white', 'black']).map((color, index) => (
                  <View key={color}>
                    <Text style={styles.pickerTeamLabel}>
                      {color === 'white' ? 'Blancos' : 'Negros'}
                      {picker?.team && index === 1 ? ' · si se ha cambiado de equipo' : ''}
                    </Text>
                    {roster[color].map((p) => (
                      <PlayerRow key={`${color}-${p.user_id}`} player={{ ...p, color }} onPress={handlePickPlayer} />
                    ))}
                  </View>
                ))}

                <Text style={styles.pickerTeamLabel}>Otro jugador (no apuntado a este partido)</Text>
                <View style={styles.otherSearchBox}>
                  <Ionicons name="search" size={16} color="#777" />
                  <TextInput
                    style={styles.otherSearchInput}
                    placeholder="Buscar por nombre..."
                    placeholderTextColor="#666"
                    value={otherQuery}
                    onChangeText={setOtherQuery}
                    autoCorrect={false}
                  />
                  {searchingOther && <ActivityIndicator size="small" color="#777" />}
                </View>
                {otherQuery.trim().length >= 2 && !searchingOther && otherResultsFiltered.length === 0 && (
                  <Text style={styles.otherSearchEmpty}>Sin resultados</Text>
                )}
                {otherResultsFiltered.map((p) => (
                  <PlayerRow key={`o-${p.id}`} player={{ ...p, user_id: p.id, color: null }} onPress={handlePickPlayer} />
                ))}

                {picker?.mode === 'mvp' ? (
                  <Text style={styles.otherSearchEmpty}>El MVP tiene que tener cuenta en la app, porque cuenta para el ranking.</Text>
                ) : (
                  <>
                    <Text style={styles.pickerTeamLabel}>Jugador sin cuenta en la app</Text>
                    <View style={styles.guestBox}>
                      <TextInput
                        style={styles.guestInput}
                        placeholder="Nombre del jugador..."
                        placeholderTextColor="#666"
                        value={guestName}
                        onChangeText={setGuestName}
                      />
                      <View style={styles.guestRow}>
                        <TouchableOpacity
                          style={[styles.guestTeamChip, guestColor === 'white' && styles.guestTeamChipActive]}
                          onPress={() => setGuestColor((prev) => (prev === 'white' ? null : 'white'))}
                        >
                          <Text style={styles.guestTeamChipText}>Blancos</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.guestTeamChip, guestColor === 'black' && styles.guestTeamChipActive]}
                          onPress={() => setGuestColor((prev) => (prev === 'black' ? null : 'black'))}
                        >
                          <Text style={styles.guestTeamChipText}>Negros</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.guestAddButton, guestName.trim().length < 2 && styles.guestAddButtonDisabled]}
                          disabled={guestName.trim().length < 2}
                          onPress={() => handlePickPlayer({ guestName: guestName.trim(), color: guestColor })}
                        >
                          <Text style={styles.guestAddButtonText}>Añadir</Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.guestHint}>No tiene cuenta en la app, así que no sumará al ranking oficial.</Text>
                    </View>
                  </>
                )}
              </ScrollView>
            )}

            <TouchableOpacity style={styles.pickerCancelButton} onPress={() => { setPicker(null); resetOtherSearch(); resetGuestForm(); }}>
              <Text style={styles.pickerCancelButtonText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Corregir la hora (o el minuto en eventos antiguos) de un evento ya registrado */}
      <Modal visible={!!editingEvent} transparent animationType="fade" onRequestClose={() => setEditingEvent(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>{editingEvent ? `${TYPE_LABEL[editingEvent.type]} · ${editingEvent.player_name}` : ''}</Text>

            <Text style={styles.modalLabel}>{editingEvent?.occurred_at ? 'Hora' : 'Minuto'}</Text>
            <TextInput
              style={styles.modalInput}
              value={editingEvent?.timeInput ?? ''}
              onChangeText={(v) => setEditingEvent((prev) => ({ ...prev, timeInput: v }))}
              keyboardType={editingEvent?.occurred_at ? 'numbers-and-punctuation' : 'number-pad'}
              placeholder={editingEvent?.occurred_at ? '21:37' : undefined}
              placeholderTextColor="#666"
            />

            <View style={styles.modalButtonRow}>
              <TouchableOpacity style={styles.modalCancelButton} onPress={() => setEditingEvent(null)}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveButton} onPress={saveEdit} disabled={savingEdit}>
                {savingEdit ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalSaveText}>Guardar</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 40 },
  centeredContainer: { flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  loadingText: { marginTop: 12, color: '#fff', fontSize: 16 },
  screenTitle: { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 16 },
  timeHint: { color: '#888', fontSize: 13, lineHeight: 18, marginBottom: 14 },
  actionRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  actionButton: { flex: 1, borderRadius: 18, paddingVertical: 26, alignItems: 'center', gap: 6 },
  goalButton: { backgroundColor: '#ff5a00' },
  saveButton: { backgroundColor: '#1f6fb2' },
  actionButtonText: { color: '#fff', fontSize: 16, fontWeight: '900', letterSpacing: 0.5 },
  mvpButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#181818', borderWidth: 1, borderColor: 'rgba(244,201,93,0.35)', borderRadius: 14, marginBottom: 24 },
  mvpButtonMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  mvpButtonText: { flex: 1, color: '#f4c95d', fontSize: 14, fontWeight: '800' },
  mvpDeleteButton: { paddingHorizontal: 14, paddingVertical: 14 },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '800', marginBottom: 10 },
  emptyState: { backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#1f1f1f', alignItems: 'center' },
  emptyText: { color: '#888', fontSize: 13, textAlign: 'center' },
  eventRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 14, borderWidth: 1, borderColor: '#222', padding: 12, marginBottom: 10, gap: 10 },
  eventMinuteBox: { minWidth: 40, paddingHorizontal: 8, height: 34, borderRadius: 9, backgroundColor: 'rgba(20,20,24,0.55)', alignItems: 'center', justifyContent: 'center' },
  eventMinuteText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  eventBody: { flex: 1 },
  eventType: { color: '#fff', fontWeight: '700', fontSize: 14 },
  eventPlayer: { color: '#999', fontSize: 12, marginTop: 2 },
  starButton: { padding: 6 },
  deleteButton: { padding: 6 },
  resultHint: { color: '#777', fontSize: 12, marginTop: -6, marginBottom: 12, lineHeight: 17 },
  resultRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  resultButtonWhite: { flex: 1, backgroundColor: '#f1f1f1', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  resultButtonWhiteText: { color: '#111', fontSize: 12, fontWeight: '900' },
  resultButtonDraw: { flex: 1, backgroundColor: '#222', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  resultButtonDrawText: { color: '#ccc', fontSize: 12, fontWeight: '900' },
  resultButtonBlack: { flex: 1, backgroundColor: '#000', borderWidth: 1, borderColor: '#333', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  teamChoiceRow: { flexDirection: 'row', gap: 12, marginTop: 16, marginBottom: 8 },
  teamChoice: { paddingVertical: 34, borderRadius: 16 },
  teamChoiceText: { fontSize: 18 },
  resultButtonBlackText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  summaryButton: { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  summaryButtonText: { color: '#111', fontSize: 15, fontWeight: '800' },

  pickerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  pickerSheet: { backgroundColor: '#141414', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: '#262626', padding: 18, maxHeight: '80%' },
  pickerTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginBottom: 12, textAlign: 'center' },
  pickerTime: { color: '#888', fontSize: 12, fontWeight: '700', marginTop: -8, marginBottom: 12, textAlign: 'center' },
  skipAssistButton: { backgroundColor: '#222', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginBottom: 12 },
  skipAssistButtonText: { color: '#ccc', fontSize: 14, fontWeight: '800' },
  pickerList: { marginBottom: 10 },
  pickerTeamLabel: { color: '#888', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 10, marginBottom: 6 },
  otherSearchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#141414', borderWidth: 1, borderColor: '#262626', borderRadius: 12, paddingHorizontal: 12, height: 42, marginBottom: 6 },
  otherSearchInput: { flex: 1, color: '#fff', fontSize: 13 },
  otherSearchEmpty: { color: '#555', fontSize: 12, textAlign: 'center', paddingVertical: 8 },
  guestBox: { backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: '#262626', borderRadius: 12, padding: 10, marginBottom: 10 },
  guestInput: { color: '#fff', fontSize: 13, height: 38, paddingHorizontal: 10, backgroundColor: '#1c1c1c', borderRadius: 10, marginBottom: 8 },
  guestRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  guestTeamChip: { paddingHorizontal: 12, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#333', alignItems: 'center', justifyContent: 'center' },
  guestTeamChipActive: { backgroundColor: '#ff5a00', borderColor: '#ff5a00' },
  guestTeamChipText: { color: '#ccc', fontSize: 12, fontWeight: '700' },
  guestAddButton: { flex: 1, height: 36, borderRadius: 10, backgroundColor: '#2a6e4e', alignItems: 'center', justifyContent: 'center' },
  guestAddButtonDisabled: { opacity: 0.4 },
  guestAddButtonText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  guestHint: { color: '#666', fontSize: 10, marginTop: 8 },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: 12, marginBottom: 8, minHeight: 60 },
  playerAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#333' },
  playerName: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '700' },
  playerId: { color: '#666', fontSize: 11, fontWeight: '700' },
  pickerCancelButton: { paddingVertical: 12, alignItems: 'center' },
  pickerCancelButtonText: { color: '#888', fontSize: 13, fontWeight: '700' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalBox: { width: '100%', maxWidth: 420, backgroundColor: '#141414', borderRadius: 18, borderWidth: 1, borderColor: '#262626', padding: 18 },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginBottom: 12 },
  modalLabel: { color: '#999', fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 10 },
  modalInput: { backgroundColor: '#1c1c1c', borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#fff', fontSize: 14 },
  modalButtonRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
  modalCancelButton: { flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: '#333' },
  modalCancelText: { color: '#ccc', fontWeight: '700' },
  modalSaveButton: { flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: 12, backgroundColor: '#ff5a00' },
  modalSaveText: { color: '#fff', fontWeight: '800' },
});
