// Bolsa de jugadores y traspasos. Un equipo muestra interés por un jugador y se avisa
// al jugador y, si tiene equipo, a su capitán. Si el jugador acepta y su capitán le
// libera, la organización valida el traspaso. En la demo se guarda en el dispositivo
// y las respuestas de los demás se simulan; con backend serán llamadas a la API y
// notificaciones push reales.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { getPlayer, getTeam, leagueOfTeam, teamPlayers } from './leaguePreviewData';
import { DEMO_CAPTAIN_TEAM_ID, DEMO_PLAYER_ID } from './leagueTeamProfiles';

const STORAGE_KEY = 'league_transfers_v1';
export const MAX_SIGNINGS = 2;

export const TRANSFER_RULES = [
  'Cualquier capitán puede mostrar interés por un agente libre o por un jugador de otro equipo.',
  'El aviso llega a la vez al jugador y al capitán de su equipo.',
  'El fichaje sale adelante solo si el jugador acepta y su capitán le libera.',
  'La organización valida cada traspaso antes de que sea oficial.',
  `Cada equipo puede hacer como máximo ${MAX_SIGNINGS} altas por temporada.`,
  'El jugador traspasado juega con su nuevo equipo desde la siguiente jornada.',
  'El mercado se cierra antes de la Final Four.',
];

export const TRANSFER_STATUS = {
  open: { label: 'Esperando respuestas', color: '#FBBF24' },
  agreed: { label: 'Pendiente de la organización', color: '#60A5FA' },
  completed: { label: 'Traspaso oficial', color: '#34D399' },
  declined: { label: 'No sale adelante', color: '#F87171' },
  rejected: { label: 'Rechazado por la organización', color: '#F87171' },
  withdrawn: { label: 'Retirado', color: '#8B9099' },
};

// Agentes libres: jugadores apuntados a la bolsa sin equipo.
export const FREE_AGENTS = [
  { id: 'fa-vll-1', cityId: 'vll', name: 'Samuel Ortega', position: 'DEL', age: 24, note: 'Delantero rápido, jugaba en fútbol 7 en Parquesol.', availability: 'Sábados y domingos' },
  { id: 'fa-vll-2', cityId: 'vll', name: 'Iván Cuesta', position: 'POR', age: 29, note: 'Portero con experiencia en liga regional.', availability: 'Solo domingos' },
  { id: 'fa-vll-3', cityId: 'vll', name: 'Mario Albillos', position: 'MED', age: 21, note: 'Recién llegado a Valladolid por estudios.', availability: 'Sábados y domingos' },
  { id: 'fa-vll-4', cityId: 'vll', name: 'Raúl Peña', position: 'DEF', age: 33, note: 'Central, juego aéreo y mucha voz.', availability: 'Sábados' },
  { id: 'fa-ovi-1', cityId: 'ovi', name: 'Pablo Fanjul', position: 'MED', age: 26, note: 'Mediocentro de toque, busca equipo competitivo.', availability: 'Sábados y domingos' },
  { id: 'fa-ovi-2', cityId: 'ovi', name: 'Nel Cueto', position: 'DEL', age: 22, note: 'Extremo zurdo, mucho regate.', availability: 'Domingos' },
  { id: 'fa-ovi-3', cityId: 'ovi', name: 'Xuan Menéndez', position: 'DEF', age: 31, note: 'Lateral, puede jugar de central.', availability: 'Sábados y domingos' },
];

// Jugadores con equipo que se han puesto "abiertos a ofertas".
const SEED_LISTED = ['ban-9', 'esg-7', 'pis-3', 'atp-10', 'car-8', 'sid-6'];

let sequence = 0;
const newId = (prefix) => `${prefix}-${Date.now()}-${(sequence += 1)}`;

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

const SEED_INTERESTS = [
  {
    // La Banda quiere a un jugador de tu equipo: te llega como capitán.
    id: 'seed-ban-nar8',
    fromTeamId: 'ban',
    playerId: 'nar-8',
    playerTeamId: 'nar',
    message: 'Nos falta gente arriba y nos encaja su perfil. Le aseguramos minutos.',
    createdAt: minutesAgo(95),
    player: 'yes',
    captain: null,
    status: 'open',
    decision: null,
  },
  {
    // Titanes FC se interesa por ti: te llega como jugador.
    id: 'seed-tit-nar5',
    fromTeamId: 'tit',
    playerId: DEMO_PLAYER_ID,
    playerTeamId: 'nar',
    message: 'Queremos montar un equipo para pelear la Final Four y serías el líder del centro del campo.',
    createdAt: minutesAgo(30),
    player: null,
    captain: null,
    status: 'open',
    decision: null,
  },
];

const SEED_HISTORY = [
  {
    id: 'seed-done-pis-esg',
    fromTeamId: 'esg',
    playerId: 'pis-4',
    playerTeamId: 'pis',
    message: '',
    createdAt: '2026-10-06T18:00:00.000Z',
    player: 'yes',
    captain: 'release',
    status: 'completed',
    decision: { approved: true, round: 3, at: '2026-10-08T09:00:00.000Z' },
  },
];

const seedNotifications = () => [
  {
    id: 'n-seed-1',
    audience: 'captain',
    interestId: 'seed-ban-nar8',
    icon: 'swap-horizontal',
    title: 'La Banda quiere fichar a un jugador tuyo',
    body: `Han mostrado interés por ${getPlayer('nar-8')?.name}. Él ya ha dicho que le interesa: decide si le liberas.`,
    createdAt: minutesAgo(95),
    read: false,
  },
  {
    id: 'n-seed-2',
    audience: 'player',
    interestId: 'seed-tit-nar5',
    icon: 'sparkles',
    title: 'Titanes FC se interesa por ti',
    body: 'Te quieren en su equipo. Responde si te interesa; tu capitán también ha recibido el aviso.',
    createdAt: minutesAgo(30),
    read: false,
  },
];

const initial = () => ({
  interests: [...SEED_INTERESTS, ...SEED_HISTORY],
  listed: SEED_LISTED,
  notifications: seedNotifications(),
  sent: [],
});

let state = initial();
let loading = null;
const listeners = new Set();
const toastListeners = new Set();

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
          state = { ...initial(), ...saved };
          listeners.forEach((listener) => listener(state));
        }
      })
      .catch(() => {});
  }
  return loading;
}

export function useTransfers() {
  const [snapshot, setSnapshot] = useState(state);
  useEffect(() => {
    listeners.add(setSnapshot);
    load();
    setSnapshot(state);
    return () => listeners.delete(setSnapshot);
  }, []);
  return snapshot;
}

// Aviso emergente cuando llega una notificación nueva (lo pinta LeagueScreen).
export function onLeagueToast(listener) {
  toastListeners.add(listener);
  return () => toastListeners.delete(listener);
}

// --- jugadores de la bolsa ---

export const freeAgent = (id) => FREE_AGENTS.find((agent) => agent.id === id);
// Jugador de la bolsa: de la liga o agente libre, con la misma forma.
export function marketPlayer(id) {
  const agent = freeAgent(id);
  if (agent) return { ...agent, teamId: null, free: true };
  const player = getPlayer(id);
  return player && { ...player, free: false };
}

export const isListed = (playerId) => state.listed.includes(playerId);
export const toggleListed = (playerId) =>
  commit({ ...state, listed: isListed(playerId) ? state.listed.filter((id) => id !== playerId) : [...state.listed, playerId] });

export function marketFor(cityId) {
  const agents = FREE_AGENTS.filter((agent) => agent.cityId === cityId).map((agent) => marketPlayer(agent.id));
  const listed = state.listed.map(marketPlayer).filter((player) => player && player.cityId === cityId);
  return [...agents, ...listed];
}

export const captainOf = (teamId) => teamPlayers(teamId).find((player) => player.captain);

// --- interés y traspasos ---

const ACTIVE = ['open', 'agreed'];
export const interestById = (id) => state.interests.find((interest) => interest.id === id);
export const activeInterest = (fromTeamId, playerId) =>
  state.interests.find((interest) => interest.fromTeamId === fromTeamId && interest.playerId === playerId && ACTIVE.includes(interest.status));
export const interestsFrom = (teamId) => state.interests.filter((interest) => interest.fromTeamId === teamId && interest.status !== 'completed');
export const interestsInto = (teamId) => state.interests.filter((interest) => interest.playerTeamId === teamId && interest.fromTeamId !== teamId && interest.status !== 'completed');
export const completedTransfers = (cityId) =>
  state.interests.filter((interest) => interest.status === 'completed' && getTeam(interest.fromTeamId)?.cityId === cityId);
export const pendingAdmin = () => state.interests.filter((interest) => interest.status === 'agreed');
export const signingsOf = (teamId) => state.interests.filter((interest) => interest.fromTeamId === teamId && (interest.status === 'completed' || interest.status === 'agreed')).length;
// Traspaso oficial de un jugador (para mostrarlo en su ficha).
export const transferOf = (playerId) => state.interests.find((interest) => interest.playerId === playerId && interest.status === 'completed');

// ¿Quién del lado del jugador tiene que responder?
export const needsCaptain = (interest) => Boolean(interest.playerTeamId) && captainOf(interest.playerTeamId)?.id !== interest.playerId;
function settle(interest) {
  if (interest.status !== 'open') return interest;
  if (interest.player === 'no' || interest.captain === 'keep') return { ...interest, status: 'declined' };
  if (interest.player === 'yes' && (!needsCaptain(interest) || interest.captain === 'release')) return { ...interest, status: 'agreed' };
  return interest;
}

function updateInterest(id, change, extra = {}) {
  const interests = state.interests.map((interest) => (interest.id === id ? settle({ ...interest, ...change }) : interest));
  commit({ ...state, ...extra, interests });
  return interests.find((interest) => interest.id === id);
}

function pushNotification(notification) {
  const item = { id: newId('n'), createdAt: new Date().toISOString(), read: false, ...notification };
  commit({ ...state, notifications: [item, ...state.notifications] });
  toastListeners.forEach((listener) => listener(item));
}

// Quién recibe el aviso cuando tu equipo se interesa por alguien.
export function recipientsFor(playerId) {
  const player = marketPlayer(playerId);
  const captain = player?.teamId ? captainOf(player.teamId) : null;
  return { player, captain: captain && captain.id !== player.id ? captain : null };
}

export function canSign(teamId) {
  return signingsOf(teamId) < MAX_SIGNINGS;
}

// Tu equipo (el de la demo) muestra interés: avisos al jugador y a su capitán.
export function showInterest(playerId, message) {
  const player = marketPlayer(playerId);
  const fromTeamId = DEMO_CAPTAIN_TEAM_ID;
  const { captain } = recipientsFor(playerId);
  const interest = {
    id: newId('int'),
    fromTeamId,
    playerId,
    playerTeamId: player.teamId,
    message: message.trim(),
    createdAt: new Date().toISOString(),
    player: null,
    captain: null,
    status: 'open',
    decision: null,
  };
  const sent = [
    { to: player.name, role: 'Jugador', interestId: interest.id },
    ...(captain ? [{ to: captain.name, role: `Capitán de ${getTeam(player.teamId).name}`, interestId: interest.id }] : []),
  ];
  commit({ ...state, interests: [interest, ...state.interests], sent: [...sent, ...state.sent] });
  simulateReplies(interest.id);
  return { interest, sent };
}

export const withdrawInterest = (id) => updateInterest(id, { status: 'withdrawn' });

// Respuestas simuladas del jugador y de su capitán, para que la demo avance sola.
function simulateReplies(id) {
  const first = interestById(id);
  const player = marketPlayer(first.playerId);
  setTimeout(() => {
    const current = interestById(id);
    if (!current || current.status !== 'open') return;
    const next = updateInterest(id, { player: 'yes' });
    pushNotification({
      audience: 'interested',
      interestId: id,
      icon: 'chatbubble-ellipses',
      title: `A ${player.name} le interesa`,
      body: next.status === 'agreed'
        ? 'Como es agente libre, el fichaje pasa directamente a la organización para validarlo.'
        : `Ahora falta que el capitán de ${getTeam(player.teamId).name} le libere.`,
    });
    if (next.status !== 'open') return;
    setTimeout(() => {
      const again = interestById(id);
      if (!again || again.status !== 'open') return;
      updateInterest(id, { captain: 'release' });
      pushNotification({
        audience: 'interested',
        interestId: id,
        icon: 'checkmark-done',
        title: 'Traspaso acordado',
        body: `${captainOf(player.teamId).name} libera a ${player.name}. La organización tiene que validarlo.`,
      });
    }, 6000);
  }, 5000);
}

// Propuestas que esperan una respuesta del usuario de la demo.
export const awaitingMe = () => state.interests.filter((interest) => interest.status === 'open' && (
  (interest.playerId === DEMO_PLAYER_ID && !interest.player)
  || (interest.playerTeamId === DEMO_CAPTAIN_TEAM_ID && interest.fromTeamId !== DEMO_CAPTAIN_TEAM_ID && needsCaptain(interest) && !interest.captain)
));

// Respuestas del usuario de la demo (como jugador o como capitán).
export function answerAsPlayer(id, wants) {
  const interest = updateInterest(id, { player: wants ? 'yes' : 'no' });
  markInterestRead(id);
  return interest;
}

export function answerAsCaptain(id, release) {
  const interest = updateInterest(id, { captain: release ? 'release' : 'keep' });
  markInterestRead(id);
  return interest;
}

// Organización.
export function decideTransfer(id, approved, note = '') {
  const interest = interestById(id);
  const round = leagueOfTeam(interest.fromTeamId).nextRound;
  const status = approved ? 'completed' : 'rejected';
  updateInterest(id, { status, decision: { approved, round, note, at: new Date().toISOString() } });
  const involvesMe = interest.fromTeamId === DEMO_CAPTAIN_TEAM_ID || interest.playerTeamId === DEMO_CAPTAIN_TEAM_ID;
  if (involvesMe) {
    const player = marketPlayer(interest.playerId);
    pushNotification({
      audience: interest.fromTeamId === DEMO_CAPTAIN_TEAM_ID ? 'interested' : 'captain',
      interestId: id,
      icon: approved ? 'shield-checkmark' : 'shield-outline',
      title: approved ? `Traspaso oficial: ${player.name}` : 'Traspaso no validado',
      body: approved
        ? `${player.name} jugará en ${getTeam(interest.fromTeamId).name} desde la jornada ${round}.`
        : `La organización no ha validado el traspaso de ${player.name}.${note ? ` “${note}”` : ''}`,
    });
  }
}

// --- notificaciones del usuario de la demo ---

export const unreadCount = () => state.notifications.filter((item) => !item.read).length;
export const markAllRead = () => commit({ ...state, notifications: state.notifications.map((item) => ({ ...item, read: true })) });
export const markInterestRead = (interestId) =>
  commit({ ...state, notifications: state.notifications.map((item) => (item.interestId === interestId ? { ...item, read: true } : item)) });

export const resetTransfersDemo = () => commit(initial());
