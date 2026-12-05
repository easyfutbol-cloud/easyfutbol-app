// Convocatoria de cada partido: los jugadores dicen si van y el capitán publica la lista.
// En la demo se guarda en el dispositivo; con backend estas funciones pasarán a llamar a la API.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { suspensionFor, teamPlayers } from './leaguePreviewData';
import { DEMO_PLAYER_ID } from './leagueTeamProfiles';

const STORAGE_KEY = 'league_callups_v1';
export const MIN_PLAYERS = 7;
export const MAX_CALLED = 12;

export const RESPONSES = {
  yes: { label: 'Voy', icon: 'checkmark-circle', color: '#34D399' },
  maybe: { label: 'Duda', icon: 'help-circle', color: '#FBBF24' },
  no: { label: 'No puedo', icon: 'close-circle', color: '#F87171' },
};

let state = { responses: {}, callups: {} };
let loading = null;
const listeners = new Set();

function commit(next) {
  state = next;
  listeners.forEach((listener) => listener(state));
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
}

function load() {
  if (!loading) {
    loading = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const saved = JSON.parse(raw);
          state = { responses: saved.responses || {}, callups: saved.callups || {} };
          listeners.forEach((listener) => listener(state));
        }
      })
      .catch(() => {});
  }
  return loading;
}

export function useCallups() {
  const [snapshot, setSnapshot] = useState(state);
  useEffect(() => {
    listeners.add(setSnapshot);
    load();
    setSnapshot(state);
    return () => listeners.delete(setSnapshot);
  }, []);
  return snapshot;
}

// Respuesta de ejemplo estable para el resto de la plantilla (la tuya empieza vacía).
function sampleResponse(matchId, playerId) {
  if (playerId === DEMO_PLAYER_ID) return null;
  let hash = 2166136261;
  for (const char of `${matchId}:${playerId}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  const roll = hash % 100;
  if (roll < 55) return 'yes';
  if (roll < 68) return 'maybe';
  if (roll < 80) return 'no';
  return null;
}

export const responseOf = (matchId, playerId) =>
  (state.responses[matchId] && playerId in state.responses[matchId] ? state.responses[matchId][playerId] : sampleResponse(matchId, playerId));

export function setResponse(matchId, playerId, value) {
  commit({ ...state, responses: { ...state.responses, [matchId]: { ...state.responses[matchId], [playerId]: value } } });
}

const key = (matchId, teamId) => `${matchId}:${teamId}`;
export const publishedCallup = (matchId, teamId) => state.callups[key(matchId, teamId)] || null;

export function publishCallup(matchId, teamId, playerIds) {
  commit({ ...state, callups: { ...state.callups, [key(matchId, teamId)]: { playerIds, publishedAt: new Date().toISOString() } } });
}

export function unpublishCallup(matchId, teamId) {
  const callups = { ...state.callups };
  delete callups[key(matchId, teamId)];
  commit({ ...state, callups });
}

// Plantilla de un partido con respuesta y sanción de cada jugador.
export function squadFor(match, teamId) {
  return teamPlayers(teamId).map((player) => ({
    player,
    response: responseOf(match.id, player.id),
    suspension: suspensionFor(player.id, match.round),
  }));
}

export function callupSummary(match, teamId) {
  const squad = squadFor(match, teamId);
  const available = squad.filter((row) => !row.suspension);
  const count = (value) => available.filter((row) => row.response === value).length;
  return {
    squad,
    yes: count('yes'),
    maybe: count('maybe'),
    no: count('no'),
    pending: count(null),
    suspended: squad.filter((row) => row.suspension).length,
    published: publishedCallup(match.id, teamId),
  };
}

export const resetCallupsDemo = () => commit({ responses: {}, callups: {} });
