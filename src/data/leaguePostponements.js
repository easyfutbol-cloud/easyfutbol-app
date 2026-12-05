// Solicitudes formales de aplazamiento: el capitán propone fechas, el rival
// acepta una (o rechaza) y la organización decide. En la demo se guarda en el
// dispositivo; con backend estas funciones pasarán a llamar a la API.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { getMatch, postponementSlots } from './leaguePreviewData';

const STORAGE_KEY = 'league_postponements_v1';

export const POSTPONE_REASONS = [
  ['players', 'Falta de jugadores'],
  ['event', 'Coincide con otro evento'],
  ['weather', 'Climatología'],
  ['force', 'Fuerza mayor'],
  ['other', 'Otro motivo'],
];
export const reasonLabel = (key) => POSTPONE_REASONS.find(([id]) => id === key)?.[1] || key;

export const POSTPONE_RULES = [
  'Cada equipo puede aplazar un partido por fase regular.',
  'La solicitud se envía con al menos 72 horas de antelación.',
  'Se proponen hasta tres fechas alternativas entre semana.',
  'El rival elige una de las fechas o rechaza la solicitud de forma motivada.',
  'La organización confirma campo y árbitro, y tiene la última palabra.',
  'El partido aplazado se juega antes de la Final Four. Si no se disputa, la organización decide el resultado según el reglamento.',
];

export const POSTPONE_STATUS = {
  awaiting_rival: { label: 'Esperando al rival', color: '#FBBF24', step: 1 },
  awaiting_admin: { label: 'Pendiente de la organización', color: '#FBBF24', step: 2 },
  approved: { label: 'Aplazamiento aprobado', color: '#34D399', step: 3 },
  rejected: { label: 'Rechazado', color: '#F87171', step: 3 },
};

const seedSlot = (matchId, index) => postponementSlots(getMatch(matchId))[index]?.id;

const SEED = [
  {
    id: 'seed-ban',
    matchId: 'vll-r5-3',
    requesterTeamId: 'ban',
    rivalTeamId: 'bar',
    submittedBy: 'Dario León',
    submittedAt: '2026-09-29T19:20:00.000Z',
    reason: 'event',
    details: 'Cuatro jugadores tienen la boda de un compañero ese fin de semana y no llegamos al mínimo para jugar.',
    slotIds: [seedSlot('vll-r5-3', 0), seedSlot('vll-r5-3', 2)],
    status: 'awaiting_admin',
    rival: { accepted: true, slotId: seedSlot('vll-r5-3', 0), note: 'Nos viene bien el miércoles.', at: '2026-09-30T10:05:00.000Z' },
    decision: null,
  },
];

let state = { requests: SEED };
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
          state = { requests: JSON.parse(raw).requests || [] };
          listeners.forEach((listener) => listener(state));
        }
      })
      .catch(() => {});
  }
  return loading;
}

export function usePostponements() {
  const [snapshot, setSnapshot] = useState(state);
  useEffect(() => {
    listeners.add(setSnapshot);
    load();
    setSnapshot(state);
    return () => listeners.delete(setSnapshot);
  }, []);
  return snapshot.requests;
}

const OPEN = ['awaiting_rival', 'awaiting_admin'];
const recent = (list) => [...list].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

export const requestForMatch = (matchId) => recent(state.requests.filter((request) => request.matchId === matchId))[0] || null;
export const openRequestOfTeam = (teamId) => state.requests.find((request) => request.requesterTeamId === teamId && OPEN.includes(request.status));
export const approvedOfTeam = (teamId) => state.requests.find((request) => request.requesterTeamId === teamId && request.status === 'approved');
export const pendingPostponements = () => state.requests.filter((request) => OPEN.includes(request.status)).length;

export const slotById = (matchId, slotId) => postponementSlots(getMatch(matchId)).find((slot) => slot.id === slotId);

// Fecha y hora vigentes de un partido (la nueva si se aprobó un aplazamiento).
export function scheduleOf(match) {
  const request = state.requests.find((item) => item.matchId === match.id && item.status === 'approved');
  const slot = request && slotById(match.id, request.decision?.slotId);
  if (!slot) return { day: match.day, time: match.time, postponed: false, inProgress: OPEN.includes(requestForMatch(match.id)?.status) };
  return { day: slot.day, time: slot.time, postponed: true, originalDay: match.day, originalTime: match.time, inProgress: false };
}

export function submitPostponement({ matchId, requesterTeamId, rivalTeamId, submittedBy, reason, details, slotIds }) {
  const request = {
    id: `pp-${matchId}-${Date.now()}`,
    matchId,
    requesterTeamId,
    rivalTeamId,
    submittedBy,
    submittedAt: new Date().toISOString(),
    reason,
    details: details.trim(),
    slotIds,
    status: 'awaiting_rival',
    rival: null,
    decision: null,
  };
  commit({ requests: [request, ...state.requests] });
  return request;
}

const patch = (id, changes) => commit({ requests: state.requests.map((item) => (item.id === id ? { ...item, ...changes } : item)) });

export const withdrawPostponement = (id) => commit({ requests: state.requests.filter((item) => item.id !== id) });

// Respuesta del capitán rival: acepta una de las fechas o rechaza con motivo.
export function respondAsRival(id, { accepted, slotId, note }) {
  patch(id, {
    status: 'awaiting_admin',
    rival: { accepted, slotId: accepted ? slotId : null, note: note?.trim() || null, at: new Date().toISOString() },
  });
}

// Decisión final de la organización.
export function decidePostponement(id, { approved, slotId, note }) {
  patch(id, {
    status: approved ? 'approved' : 'rejected',
    decision: { approved, slotId: approved ? slotId : null, note: note?.trim() || null, at: new Date().toISOString() },
  });
}

export const resetPostponementsDemo = () => commit({ requests: SEED });
