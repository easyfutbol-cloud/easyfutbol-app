

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import CoverBackdrop from '../components/CoverBackdrop';
import { useRefocusLoad } from '../utils/useFocusLoad';
import {
  ActivityIndicator,
  Alert,
  ImageBackground,
  Linking,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../api/client';
import PlayerStatsShareModal from '../components/PlayerStatsShareCard';
import MyMatchesList from '../components/matches/MyMatchesList';
import { colors, layout, radii, spacing } from '../theme';
import { cancellationPolicyMessage, getCancellationPolicy } from '../utils/cancellationPolicy';
import { countTeamPlayers, groupAttendeesByTeam } from '../utils/matchTeams';

const PUBLIC_BASE = String(api?.defaults?.baseURL || '').replace(/\/api\/?$/, '');

const ORANGE = colors.orange;
const DARK = colors.background;
const CARD = colors.surface;
const CARD_SOFT = colors.surfaceElevated;
const TEXT = colors.white;
const MUTED = colors.textMuted;
const BORDER = colors.border;

const MATCH_IMAGES = [
  require('../../assets/matches/match-1.jpg'),
  require('../../assets/matches/match-3.jpg'),
  require('../../assets/matches/match-7.jpg'),
  require('../../assets/matches/match-9.jpg'),
];

function getMatchImage(match) {
  const rawId = Number(match?.id ?? match?.match_id);
  const index = Number.isFinite(rawId) ? Math.abs(rawId) % MATCH_IMAGES.length : 0;
  return MATCH_IMAGES[index];
}

const fieldInfo = {
  rondilla: {
    name: 'Rondilla',
    mapsUrl: 'https://maps.google.com/?q=Campo+La+Rondilla+Valladolid',
    instructions:
      'Intenta llegar por la entrada principal del complejo. Si es tu primera vez, ve con algo de margen para localizar el campo de fútbol 7.',
  },
  canterac: {
    name: 'Canterac',
    mapsUrl: 'https://maps.google.com/?q=Complejo+Deportivo+Canterac+Valladolid',
    instructions:
      'Accede por la entrada principal del complejo deportivo. El campo de fútbol 7 está dentro de la instalación.',
  },
  ribera: {
    name: 'Ribera de Castilla',
    mapsUrl: 'https://maps.google.com/?q=Ribera+de+Castilla+Valladolid+campo+futbol',
    instructions:
      'Accede al recinto con tiempo suficiente. Busca la zona de campos de fútbol y revisa el grupo por si hay alguna indicación extra.',
  },
  'ribera de castilla': {
    name: 'Ribera de Castilla',
    mapsUrl: 'https://maps.google.com/?q=Ribera+de+Castilla+Valladolid+campo+futbol',
    instructions:
      'Accede al recinto con tiempo suficiente. Busca la zona de campos de fútbol y revisa el grupo por si hay alguna indicación extra.',
  },
  'san pedro': {
    name: 'San Pedro Regalado',
    mapsUrl: 'https://maps.google.com/?q=Campo+San+Pedro+Regalado+Valladolid',
    instructions:
      'Llega con margen para encontrar el acceso correcto al campo. Revisa la camiseta antes de salir de casa.',
  },
  'san pedro regalado': {
    name: 'San Pedro Regalado',
    mapsUrl: 'https://maps.google.com/?q=Campo+San+Pedro+Regalado+Valladolid',
    instructions:
      'Llega con margen para encontrar el acceso correcto al campo. Revisa la camiseta antes de salir de casa.',
  },
  'hermanos lesmes': {
    name: 'Hermanos Lesmes',
    mapsUrl: 'https://maps.google.com/?q=Campo+Hermanos+Lesmes+Valladolid',
    instructions:
      'Accede al campo con unos minutos de margen para organizar equipos y empezar puntuales.',
  },
  'martin luquero': {
    name: 'Martín Luquero',
    mapsUrl: 'https://maps.google.com/?q=Campo+Martin+Luquero+Valladolid',
    instructions:
      'Ve con algo de tiempo si no conoces el campo. Revisa bien el color de camiseta antes de llegar.',
  },
  'martín luquero': {
    name: 'Martín Luquero',
    mapsUrl: 'https://maps.google.com/?q=Campo+Martin+Luquero+Valladolid',
    instructions:
      'Ve con algo de tiempo si no conoces el campo. Revisa bien el color de camiseta antes de llegar.',
  },
};

function normalizeText(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatDate(value) {
  if (!value) return 'Fecha pendiente';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function formatTime(value) {
  if (!value) return '';

  const stringValue = String(value);
  if (/^\d{2}:\d{2}/.test(stringValue)) {
    return stringValue.slice(0, 5);
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return stringValue;

  return date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getFieldDetails(fieldName) {
  const normalized = normalizeText(fieldName);

  if (fieldInfo[normalized]) {
    return fieldInfo[normalized];
  }

  const key = Object.keys(fieldInfo).find((item) => normalized.includes(item));

  if (key) {
    return fieldInfo[key];
  }

  return {
    name: fieldName || 'Campo pendiente',
    mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(fieldName || 'EasyFutbol')}`,
    instructions:
      'Revisa la ubicación antes de salir y llega con margen para organizar equipos y empezar a tiempo.',
  };
}

function getTicketColor(ticketType) {
  const normalized = normalizeText(ticketType);

  if (normalized.includes('blanc') || normalized.includes('white')) return 'Blanca';
  if (normalized.includes('negr') || normalized.includes('black')) return 'Negra';

  return ticketType || 'Por confirmar';
}

function getItemUserId(item) {
  return item?.user_id || item?.userId || item?.user?.id || item?.player_id || item?.playerId || item?.id;
}

function getItemMatchId(item) {
  return item?.match_id || item?.matchId || item?.match?.id || item?.id;
}

function getItemStartsAt(item) {
  return (
    item?.starts_at ||
    item?.start_time ||
    item?.date ||
    item?.fecha ||
    item?.match?.starts_at ||
    item?.match?.start_time ||
    item?.match?.date ||
    item?.match?.fecha
  );
}

function getItemEndsAt(item) {
  return (
    item?.ends_at ||
    item?.end_time ||
    item?.hora_fin ||
    item?.match?.ends_at ||
    item?.match?.end_time ||
    item?.match?.hora_fin
  );
}

function getItemResult(item) {
  return (
    item?.result ||
    item?.resultado ||
    item?.score ||
    item?.final_score ||
    item?.match?.result ||
    item?.match?.resultado ||
    item?.match?.score ||
    item?.match?.final_score ||
    'Resultado pendiente'
  );
}

function getItemMvp(item) {
  return (
    item?.mvp_name ||
    item?.mvp ||
    item?.mvp_player ||
    item?.match?.mvp_name ||
    item?.match?.mvp ||
    item?.match?.mvp_player ||
    'MVP pendiente'
  );
}

function getPersonalStatValue(item, keys, fallback = 0) {
  for (const key of keys) {
    if (item?.[key] !== undefined && item?.[key] !== null) return item[key];
    if (item?.stats?.[key] !== undefined && item?.stats?.[key] !== null) return item.stats[key];
    if (item?.personal_stats?.[key] !== undefined && item?.personal_stats?.[key] !== null) return item.personal_stats[key];
  }

  return fallback;
}

function getInscriptionId(entry) {
  return entry?.inscription_id || entry?.inscriptionId || entry?.inscription?.id || entry?.id;
}

async function cancelInscriptionRequest(inscriptionId, token) {
  const endpoints = [
    { method: 'patch', url: `/inscriptions/${inscriptionId}/cancel` },
    { method: 'post', url: `/inscriptions/${inscriptionId}/cancel` },
    { method: 'delete', url: `/inscriptions/${inscriptionId}` },
  ];

  let lastError = null;

  for (const endpoint of endpoints) {
    try {
      if (endpoint.method === 'delete') {
        return await api.delete(endpoint.url, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }

      return await api[endpoint.method](endpoint.url, null, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (error) {
      lastError = error;
      const status = error?.response?.status;

      if (status !== 404 && status !== 405) {
        throw error;
      }
    }
  }

  throw lastError;
}

function getItemPlayers(item) {
  return (
    item?.players ||
    item?.inscritos ||
    item?.attendees ||
    item?.inscriptions ||
    item?.confirmedPlayers ||
    item?.confirmed_players ||
    item?.match?.players ||
    item?.match?.inscritos ||
    []
  );
}

function extractArrayFromResponse(responseData) {
  return Array.isArray(responseData)
    ? responseData
    : responseData?.data ||
        responseData?.inscriptions ||
        responseData?.matches ||
        responseData?.partidos ||
        responseData?.results ||
        [];
}

async function fetchMyMatchesData(token) {
  try {
    const response = await api.get('/me/inscriptions', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    console.log('Mis partidos cargado desde: /me/inscriptions');
    return {
      endpoint: '/me/inscriptions',
      data: extractArrayFromResponse(response.data),
    };
  } catch (error) {
    console.log('Error cargando /me/inscriptions:', error?.response?.data || error.message);
    throw error;
  }
}

function itemBelongsToUser(item, userId) {
  if (!userId) return true;

  const directUserId = item?.user_id || item?.userId || item?.user?.id || item?.inscription?.user_id;

  if (directUserId && String(directUserId) === String(userId)) {
    return true;
  }

  const players = getItemPlayers(item);

  if (!Array.isArray(players) || players.length === 0) {
    return false;
  }

  return players.some((player) => String(getItemUserId(player)) === String(userId));
}

export default function MisPartidosScreen({ navigation }) {
  const [matches, setMatches] = useState([]);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [activeTab, setActiveTab] = useState('upcoming');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statsCard, setStatsCard] = useState(null);
  const [teams, setTeams] = useState(() => groupAttendeesByTeam([]));
  const [teamsStatus, setTeamsStatus] = useState('loading');

  const selectedField = useMemo(() => {
    if (!selectedMatch) return null;
    return getFieldDetails(selectedMatch.field || selectedMatch.campo || selectedMatch.location);
  }, [selectedMatch]);

  const selectedMatchId = selectedMatch?.id;
  const selectedInscriptions = selectedMatch?.inscriptions;

  // /me/inscriptions solo trae mis entradas: los equipos salen de los asistentes.
  // Se recargan al reclamar o cancelar una entrada, que cambia las inscripciones.
  useEffect(() => {
    if (!selectedMatchId) return undefined;
    let cancelled = false;
    api.get(`/matches/${selectedMatchId}/attendees`)
      .then((response) => {
        if (cancelled) return;
        setTeams(groupAttendeesByTeam(response.data?.data?.attendees));
        setTeamsStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setTeamsStatus('error');
      });
    return () => {
      cancelled = true;
      setTeamsStatus('loading');
    };
  }, [selectedMatchId, selectedInscriptions]);

  const loadMatches = async () => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        setMatches([]);
        return;
      }

      const storedUser = await AsyncStorage.getItem('user');
      const user = storedUser ? JSON.parse(storedUser) : null;
      const userId = user?.id;

      const { data } = await fetchMyMatchesData(token);
      console.log('Mis inscripciones recibidas:', data.length);

      const groupedByMatch = data.reduce((acc, item) => {
        const match = item.match || item;
        const matchId = getItemMatchId(item);
        const startsAt = getItemStartsAt(item);

        if (!matchId || !startsAt) return acc;

        const rawStatus = normalizeText(item.status || item.estado || item.inscription_status || item?.inscription?.status);
        const isConfirmed = !rawStatus || rawStatus === 'confirmed' || rawStatus === 'confirmado';

        if (!isConfirmed) return acc;

        if (!acc[matchId]) {
          acc[matchId] = {
            ...match,
            id: matchId,
            date: startsAt,
            start_time: startsAt,
            end_time: getItemEndsAt(item),
            title: item.title || item.match_title || item.nombre || item.name || match.title || match.nombre || match.name,
            field: item.field_name || item.field || item.campo || item.location || match.field_name || match.field || match.campo || match.location,
            status: 'Confirmado',
            result: getItemResult(item),
            mvp: getItemMvp(item),
            inscriptions: [],
            players: [],
          };
        }

        acc[matchId].inscriptions.push({
          ...item,
          id: item.inscription_id || item.inscriptionId || item.inscription?.id || item.id,
          ticket_type: item.ticket_type || item.ticketType || item.camiseta || item.inscription?.ticket_type,
        });

        acc[matchId].players.push({
          ...item,
          id: item.user_id || item.userId || item.player_id || item.playerId || item.user?.id || item.id,
          name: item.name || item.nombre || item.user_name || item.user?.name || item.player_name || 'Jugador',
          ticket_type: item.ticket_type || item.ticketType || item.camiseta || item.inscription?.ticket_type,
        });

        return acc;
      }, {});

      const groupedMatches = Object.values(groupedByMatch).sort((a, b) => {
        return new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
      });

      console.log('Mis partidos visibles:', groupedMatches.length);
      setMatches(groupedMatches);
    } catch (error) {
      console.log('Error cargando mis inscripciones:', error?.response?.data || error.message);
      setMatches([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, []);
  useRefocusLoad(useCallback(() => { loadMatches(); }, []));

  const openLocation = async (url) => {
    try {
      const supported = await Linking.canOpenURL(url);

      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Ubicación no disponible', 'No se ha podido abrir la ubicación del campo.');
      }
    } catch (error) {
      Alert.alert('Ubicación no disponible', 'No se ha podido abrir la ubicación del campo.');
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadMatches();
  };

  const applyAssignmentToEntry = (entry, assignment) => {
    const entryId = getInscriptionId(entry);
    const apply = (item) => (String(getInscriptionId(item)) === String(entryId) ? { ...item, ...assignment } : item);

    setMatches((current) =>
      current.map((match) => ({ ...match, inscriptions: (match.inscriptions || []).map(apply) }))
    );
    setSelectedMatch((current) =>
      current ? { ...current, inscriptions: (current.inscriptions || []).map(apply) } : current
    );
  };

  const handleClaimForMe = async (entry) => {
    const claimToken = entry?.claim_token;
    if (!claimToken) return;

    try {
      await api.post(`/inscriptions/claim/${claimToken}`);
      const storedUser = await AsyncStorage.getItem('user');
      const me = storedUser ? JSON.parse(storedUser) : null;
      applyAssignmentToEntry(entry, {
        assigned_user_id: me?.id,
        assigned_name: me?.name || me?.username || 'Tú',
        assigned_avatar_url: me?.avatar_url,
      });
    } catch (error) {
      Alert.alert('No se pudo asignar', error?.response?.data?.msg || error.message || 'Inténtalo de nuevo.');
    }
  };

  const handleShareTicketLink = async (entry) => {
    const claimToken = entry?.claim_token;
    if (!claimToken) return;

    // El EasyPass de primera compra es personal; si la consulta falla, el servidor lo valida al reclamar.
    const check = await api.get(`/inscriptions/claim/${claimToken}`).catch(() => null);
    if (check?.data?.can_share === false) {
      Alert.alert('Plaza personal', check.data.share_msg);
      return;
    }

    // WhatsApp y similares solo convierten en pulsable un enlace http(s), nunca
    // un esquema personalizado (easyfutbol://), así que compartimos la página
    // puente del backend, que a su vez abre la app.
    const link = `${PUBLIC_BASE}/claim/${claimToken}`;
    const matchTitle = selectedMatch?.title || selectedMatch?.nombre || selectedMatch?.name || 'un partido de EasyFutbol';
    const message = `⚽ Te han invitado a jugar: ${matchTitle}\n\nÚnete al partido para que puedan contar tus estadísticas. Recuerda que tienes que tener la app instalada con la sesión iniciada.\n\n${link}`;

    try {
      await Share.share({ message });
    } catch (error) {
      console.log('Error compartiendo enlace de entrada', error?.message || error);
    }
  };

  const handleCancelInscription = (entry) => {
    const inscriptionId = getInscriptionId(entry);

    if (!inscriptionId) {
      Alert.alert('No se puede cancelar', 'No se ha encontrado el identificador de esta entrada.');
      return;
    }

    const startsAt =
      entry?.starts_at ||
      entry?.start_date ||
      selectedMatch?.starts_at ||
      selectedMatch?.start_date ||
      selectedMatch?.date;
    const isPlus = Boolean(entry?.is_plus);
    const policy = getCancellationPolicy(startsAt, isPlus);
    const { refundEligible } = policy;
    const policyMessage = cancellationPolicyMessage(
      policy,
      ` La entrada se cancelará sin devolución.${isPlus ? ' Además, recibirás un aviso Plus.' : ''}`
    );

    Alert.alert(
      'Cancelar entrada',
      `¿Quieres cancelar solo esta entrada? Las demás entradas del partido seguirán activas.\n\n${policyMessage}`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: refundEligible ? 'Sí, cancelar' : 'Cancelar sin devolución',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('token');

              if (!token) {
                Alert.alert('Sesión expirada', 'Vuelve a iniciar sesión para cancelar la entrada.');
                return;
              }

              const response = await cancelInscriptionRequest(inscriptionId, token);

              setMatches((currentMatches) =>
                currentMatches
                  .map((match) => {
                    const updatedInscriptions = (match.inscriptions || []).filter(
                      (item) => String(getInscriptionId(item)) !== String(inscriptionId)
                    );

                    if (updatedInscriptions.length === 0) {
                      return null;
                    }

                    return {
                      ...match,
                      inscriptions: updatedInscriptions,
                      players: updatedInscriptions,
                      camiseta:
                        updatedInscriptions[0]?.ticket_type ||
                        updatedInscriptions[0]?.ticketType ||
                        updatedInscriptions[0]?.camiseta ||
                        match.camiseta,
                    };
                  })
                  .filter(Boolean)
              );

              setSelectedMatch((currentMatch) => {
                if (!currentMatch) return currentMatch;

                const updatedInscriptions = (currentMatch.inscriptions || []).filter(
                  (item) => String(getInscriptionId(item)) !== String(inscriptionId)
                );

                if (updatedInscriptions.length === 0) {
                  return null;
                }

                return {
                  ...currentMatch,
                  inscriptions: updatedInscriptions,
                  players: updatedInscriptions,
                  camiseta:
                    updatedInscriptions[0]?.ticket_type ||
                    updatedInscriptions[0]?.ticketType ||
                    updatedInscriptions[0]?.camiseta ||
                    currentMatch.camiseta,
                };
              });

              Alert.alert('Entrada cancelada', response?.data?.msg || 'Se ha cancelado solo esta entrada.');
              loadMatches();
            } catch (error) {
              const message =
                error?.response?.data?.message ||
                error?.response?.data?.error ||
                error?.response?.data?.msg ||
                'No se ha podido cancelar la entrada. Inténtalo de nuevo.';

              Alert.alert('No se pudo cancelar', message);
            }
          },
        },
      ]
    );
  };

  const now = Date.now();
  const upcomingMatches = matches.filter((match) => new Date(match.start_time || match.date).getTime() >= now - 2 * 60 * 60 * 1000);
  const pastMatches = matches
    .filter((match) => new Date(match.start_time || match.date).getTime() < now - 2 * 60 * 60 * 1000)
    .sort((a, b) => new Date(b.start_time || b.date).getTime() - new Date(a.start_time || a.date).getTime());
  const visibleMatches = activeTab === 'upcoming' ? upcomingMatches : pastMatches;

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={ORANGE} />
        <Text style={styles.loadingText}>Cargando tus partidos...</Text>
      </View>
    );
  }

  if (selectedMatch) {
    const date = selectedMatch.date || selectedMatch.fecha || selectedMatch.start_date || selectedMatch.starts_at;
    const startTime = selectedMatch.start_time || selectedMatch.hora_inicio || selectedMatch.time || selectedMatch.starts_at;
    const endTime = selectedMatch.end_time || selectedMatch.hora_fin;
    const ticket = getTicketColor(selectedMatch.camiseta || selectedMatch.ticket_type || selectedMatch.ticketType);
    const status = selectedMatch.status || selectedMatch.estado || 'Confirmado';
    const totalPlayers = countTeamPlayers(teams);
    const emptyTeamText =
      teamsStatus === 'loading'
        ? 'Cargando jugadores…'
        : teamsStatus === 'error'
          ? 'No se pudieron cargar los jugadores'
          : 'Sin jugadores asignados';
    const renderTeamPlayer = (player, index) => (
      <Text key={player.id} style={styles.playerText}>
        {index + 1}. {player.name}{player.tickets > 1 ? ` ×${player.tickets}` : ''}
      </Text>
    );
    const isPastMatch = new Date(date).getTime() < Date.now() - 2 * 60 * 60 * 1000;
    const inscriptions = selectedMatch.inscriptions || [];
    const firstInscription = inscriptions[0] || selectedMatch;
    const goals = getPersonalStatValue(firstInscription, ['goals', 'goles']);
    const assists = getPersonalStatValue(firstInscription, ['assists', 'asistencias']);
    const saves = getPersonalStatValue(firstInscription, ['saves', 'paradas']);
    const personalMvp = Boolean(firstInscription.is_mvp || firstInscription.mvp || firstInscription.es_mvp);
    const rawResult = selectedMatch.result || selectedMatch.resultado || '';
    const resultLabels = { win: 'Victoria', loss: 'Derrota', draw: 'Empate' };
    const resultLabel = resultLabels[String(rawResult).toLowerCase()] || rawResult || 'Pendiente';
    const hasPostMatchData = resultLabel !== 'Pendiente' || personalMvp || goals > 0 || assists > 0 || saves > 0;
    const recapHeadline = personalMvp
      ? 'Una actuación para recordar'
      : goals > 0
      ? `${goals} ${goals === 1 ? 'gol' : 'goles'} en tu último partido`
      : saves > 0
      ? `${saves} ${saves === 1 ? 'parada' : 'paradas'} bajo palos`
      : 'Partido completado';
    const sharePostMatchRecap = async () => {
      let me = null;
      try {
        const storedUser = await AsyncStorage.getItem('user');
        me = storedUser ? JSON.parse(storedUser) : null;
      } catch {
        me = null;
      }
      // La foto guardada al iniciar sesión puede ser antigua (y el servidor
      // borra la anterior al cambiarla): se pide la actual.
      let avatarUrl = me?.avatar_url || null;
      try {
        const { data } = await api.get('/me/profile');
        // La respuesta es { ok, data: { user } }.
        const profileUser = data?.data?.user || data?.user;
        if (profileUser) {
          avatarUrl = profileUser.avatar_url || null;
          if (me && me.avatar_url !== avatarUrl) {
            AsyncStorage.setItem('user', JSON.stringify({ ...me, avatar_url: avatarUrl })).catch(() => {});
          }
        }
      } catch {}
      setStatsCard({
        name: me?.name || me?.username || 'Jugador',
        avatarUrl,
        goals,
        assists,
        isMvp: personalMvp,
        date,
      });
    };

    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <PlayerStatsShareModal
          visible={!!statsCard}
          onClose={() => setStatsCard(null)}
          name={statsCard?.name}
          avatarUrl={statsCard?.avatarUrl}
          goals={statsCard?.goals}
          assists={statsCard?.assists}
          isMvp={statsCard?.isMvp}
          date={statsCard?.date}
        />
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => setSelectedMatch(null)}
          accessibilityRole="button"
        >
          <Ionicons name="chevron-back" size={22} color={TEXT} />
          <Text style={styles.backButtonText}>Volver a mis partidos</Text>
        </TouchableOpacity>

        <ImageBackground
          source={getMatchImage(selectedMatch)}
          style={styles.heroCard}
          imageStyle={styles.heroCardImage}
        >
          <BlurView
            intensity={14}
            tint="dark"
            experimentalBlurMethod="dimezisBlurView"
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(8,10,14,0.24)', 'rgba(8,10,14,0.96)']}
            style={styles.heroCardContent}
          >
          <Text style={styles.heroLabel}>Partido EasyFutbol</Text>
          <Text style={styles.heroTitle}>{selectedMatch.title || selectedMatch.nombre || selectedMatch.name || 'Tu partido'}</Text>

          <View style={styles.infoRow}>
            <Ionicons name="calendar-outline" size={18} color={ORANGE} />
            <Text style={styles.infoText}>{formatDate(date)}</Text>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="time-outline" size={18} color={ORANGE} />
            <Text style={styles.infoText}>
              {formatTime(startTime)}{endTime ? ` - ${formatTime(endTime)}` : ''}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={18} color={ORANGE} />
            <Text style={styles.infoText}>{selectedField?.name}</Text>
          </View>
          </LinearGradient>
        </ImageBackground>

        <View style={styles.twoColumns}>
          <View style={styles.smallCard}>
            <Text style={styles.smallCardLabel}>Tu camiseta</Text>
            <Text style={styles.shirtText}>{ticket}</Text>
          </View>

          <View style={styles.smallCard}>
            <Text style={styles.smallCardLabel}>Estado</Text>
            <Text style={styles.statusText}>{status}</Text>
          </View>
        </View>

        {inscriptions.length > 0 && (
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="ticket-outline" size={20} color={ORANGE} />
              <Text style={styles.sectionTitle}>{inscriptions.length === 1 ? 'Tu entrada' : 'Tus entradas'}</Text>
            </View>
            {inscriptions.map((entry, index) => {
              const entryId = getInscriptionId(entry);
              const isClaimed = !!entry.assigned_user_id;

              if (entry.reserved_by_other) {
                return (
                  <View key={`entry-detail-${entryId || index}-${index}`} style={styles.entryRow}>
                    <View style={styles.entryInfo}>
                      <Text style={styles.entryText}>Entrada {index + 1}</Text>
                      <Text style={styles.entryMuted}>Camiseta {getTicketColor(entry.ticket_type || entry.ticketType || entry.camiseta)}</Text>
                      <Text style={styles.entryReservedBy}>Partido reservado por {entry.reserved_by_name || 'otro jugador'}</Text>
                      <Text style={styles.entryMuted}>Solo quien lo reservó puede gestionar o cancelar esta entrada.</Text>
                    </View>
                  </View>
                );
              }

              return (
                <View key={`entry-detail-${entryId || index}-${index}`} style={styles.entryRow}>
                  <View style={styles.entryInfo}>
                    <Text style={styles.entryText}>Entrada {index + 1}</Text>
                    <Text style={styles.entryMuted}>Camiseta {getTicketColor(entry.ticket_type || entry.ticketType || entry.camiseta)}</Text>
                    {isClaimed || !isPastMatch ? (
                      <Text style={isClaimed ? styles.entryAssigned : styles.entryUnassigned}>
                        {isClaimed ? `Juega: ${entry.assigned_name || 'Jugador'}` : 'Sin asignar todavía'}
                      </Text>
                    ) : null}
                    {!isClaimed && !isPastMatch && (
                      <View style={styles.entryActionsRow}>
                        <TouchableOpacity style={styles.assignMeButton} onPress={() => handleClaimForMe(entry)}>
                          <Text style={styles.assignMeButtonText}>Voy yo</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.assignShareButton} onPress={() => handleShareTicketLink(entry)}>
                          <Ionicons name="share-social-outline" size={12} color={TEXT} />
                          <Text style={styles.assignShareButtonText}>Enviar enlace</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  {!isPastMatch && (
                    <TouchableOpacity style={styles.cancelEntryButton} onPress={() => handleCancelInscription(entry)}>
                      <Text style={styles.cancelEntryButtonText}>Cancelar</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {isPastMatch && (
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="stats-chart-outline" size={20} color={ORANGE} />
              <Text style={styles.sectionTitle}>Resumen del partido</Text>
            </View>

            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.smallCardLabel}>Resultado</Text>
                <Text style={styles.statValue}>{resultLabel}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.smallCardLabel}>MVP</Text>
                <Text style={styles.statValue}>{selectedMatch.mvp || 'Pendiente'}</Text>
              </View>
            </View>

            <Text style={styles.personalStatsTitle}>Tus estadísticas</Text>
            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.smallCardLabel}>Goles</Text>
                <Text style={styles.statValue}>{goals}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.smallCardLabel}>Asistencias</Text>
                <Text style={styles.statValue}>{assists}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.smallCardLabel}>Paradas</Text>
                <Text style={styles.statValue}>{saves}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.smallCardLabel}>MVP</Text>
                <Text style={styles.statValue}>{personalMvp ? 'Sí' : 'No'}</Text>
              </View>
            </View>
          </View>
        )}

        {isPastMatch && hasPostMatchData && (
          <LinearGradient colors={['#211A16', '#14171C']} style={styles.recapCard}>
            <View style={styles.recapTop}>
              <View style={styles.recapIcon}><Ionicons name="sparkles" size={20} color={ORANGE}/></View>
              <View style={{flex:1}}><Text style={styles.recapEyebrow}>TU PARTIDO</Text><Text style={styles.recapTitle}>{recapHeadline}</Text></View>
            </View>
            <Text style={styles.recapText}>
              {resultLabel}. Terminaste el encuentro con {goals} {goals === 1 ? 'gol' : 'goles'}, {assists} {assists === 1 ? 'asistencia' : 'asistencias'}{saves > 0 ? ` y ${saves} ${saves === 1 ? 'parada' : 'paradas'}` : ''}{personalMvp ? ', además de ser elegido MVP' : ''}.
            </Text>
            <TouchableOpacity style={styles.shareRecapButton} onPress={sharePostMatchRecap}>
              <Ionicons name="share-social-outline" size={18} color={TEXT}/><Text style={styles.shareRecapText}>Compartir mi partido</Text>
            </TouchableOpacity>
          </LinearGradient>
        )}

        {isPastMatch && (
          <TouchableOpacity style={styles.fullSummaryButton} onPress={() => navigation.navigate('PostMatchSummary', { matchId: selectedMatch.id })}>
            <View><Text style={styles.fullSummaryEyebrow}>ACTA COMPLETA</Text><Text style={styles.fullSummaryText}>Ver marcador, MVP y alineaciones</Text></View>
            <Ionicons name="chevron-forward" size={22} color={TEXT}/>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.locationButton} onPress={() => openLocation(selectedField.mapsUrl)}>
          <Ionicons name="navigate" size={20} color={TEXT} />
          <Text style={styles.locationButtonText}>Abrir ubicación</Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="alarm-outline" size={20} color={ORANGE} />
            <Text style={styles.sectionTitle}>Puntualidad</Text>
          </View>
          <Text style={styles.paragraph}>
            Intenta estar en el campo 10 minutos antes del inicio. Así podemos organizar equipos, revisar camisetas y empezar el partido a tiempo.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="map-outline" size={20} color={ORANGE} />
            <Text style={styles.sectionTitle}>Indicaciones del campo</Text>
          </View>
          <Text style={styles.paragraph}>{selectedField.instructions}</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.sectionHeaderBetween}>
            <View style={styles.sectionHeaderInline}>
              <Ionicons name="people-outline" size={20} color={ORANGE} />
              <Text style={styles.sectionTitle}>Equipos e inscritos</Text>
            </View>
            <Text style={styles.totalPlayers}>{totalPlayers} jugadores</Text>
          </View>

          <View style={styles.teamsContainer}>
            <View style={styles.teamBox}>
              <Text style={styles.teamTitle}>Equipo blanco</Text>
              {teamsStatus === 'ready' && teams.white.length > 0 ? (
                teams.white.map(renderTeamPlayer)
              ) : (
                <Text style={styles.emptyTeamText}>{emptyTeamText}</Text>
              )}
            </View>

            <View style={styles.teamBox}>
              <Text style={styles.teamTitle}>Equipo negro</Text>
              {teamsStatus === 'ready' && teams.black.length > 0 ? (
                teams.black.map(renderTeamPlayer)
              ) : (
                <Text style={styles.emptyTeamText}>{emptyTeamText}</Text>
              )}
            </View>
          </View>

          {teamsStatus === 'ready' && teams.pending.length > 0 && (
            <View style={styles.pendingPlayersBox}>
              <Text style={styles.teamTitle}>Por confirmar camiseta</Text>
              {teams.pending.map(renderTeamPlayer)}
            </View>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="checkmark-circle-outline" size={20} color={ORANGE} />
            <Text style={styles.sectionTitle}>Normas rápidas</Text>
          </View>
          <Text style={styles.rule}>• Ven puntual y respeta el color de camiseta.</Text>
          <Text style={styles.rule}>• Las faltas y fueras se gestionan con honestidad.</Text>
          <Text style={styles.rule}>• Si no hay portero fijo, se rota durante el partido.</Text>
          <Text style={styles.rule}>• Buen ambiente ante todo.</Text>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={styles.container}>
      <CoverBackdrop />
      <MyMatchesList
        navigation={navigation}
        upcoming={upcomingMatches}
        past={pastMatches}
        tab={activeTab}
        onTab={setActiveTab}
        onOpen={setSelectedMatch}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        getField={getFieldDetails}
        getImage={getMatchImage}
        openLocation={openLocation}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DARK,
  },
  content: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    padding: layout.screenPadding,
    paddingBottom: spacing(5),
  },
  recapCard:{ padding:spacing(2),borderRadius:radii.large,borderWidth:1,borderColor:'rgba(255,90,0,.22)',marginBottom:spacing(1.5) },
  recapTop:{ flexDirection:'row',alignItems:'center',gap:spacing(1) },
  recapIcon:{ width:42,height:42,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,90,0,.12)' },
  recapEyebrow:{ color:ORANGE,fontSize:9,fontWeight:'900',letterSpacing:1 },
  recapTitle:{ color:TEXT,fontSize:17,fontWeight:'900',marginTop:3 },
  recapText:{ color:MUTED,fontSize:13,lineHeight:20,marginTop:spacing(1.25) },
  shareRecapButton:{ minHeight:46,marginTop:spacing(1.5),borderRadius:radii.medium,backgroundColor:ORANGE,flexDirection:'row',gap:8,alignItems:'center',justifyContent:'center' },
  shareRecapText:{ color:TEXT,fontSize:13,fontWeight:'900' },
  fullSummaryButton:{ minHeight:66,marginBottom:spacing(1.5),paddingHorizontal:spacing(1.75),borderRadius:radii.large,backgroundColor:'#191c22',borderWidth:1,borderColor:'#343840',flexDirection:'row',alignItems:'center',justifyContent:'space-between' },
  fullSummaryEyebrow:{ color:ORANGE,fontSize:9,fontWeight:'900',letterSpacing:1 },
  fullSummaryText:{ color:TEXT,fontSize:14,fontWeight:'900',marginTop:4 },
  centerContainer: {
    flex: 1,
    backgroundColor: DARK,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  loadingText: {
    color: TEXT,
    marginTop: 12,
    fontSize: 15,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 14,
  },
  backButtonText: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 15,
  },
  heroCard: {
    backgroundColor: CARD,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 14,
    minHeight: 260,
    overflow: 'hidden',
  },
  heroCardImage: {
    resizeMode: 'cover',
  },
  heroCardContent: {
    flex: 1,
    minHeight: 260,
    justifyContent: 'flex-end',
    padding: spacing(2.25),
  },
  heroLabel: {
    color: ORANGE,
    fontWeight: '900',
    fontSize: 13,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  heroTitle: {
    color: TEXT,
    fontSize: 26,
    fontWeight: '900',
    marginBottom: 14,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 8,
  },
  infoText: {
    color: TEXT,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  twoColumns: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  smallCard: {
    flex: 1,
    backgroundColor: CARD,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 15,
  },
  smallCardLabel: {
    color: MUTED,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 5,
  },
  shirtText: {
    color: TEXT,
    fontSize: 21,
    fontWeight: '900',
  },
  statusText: {
    color: ORANGE,
    fontSize: 19,
    fontWeight: '900',
  },
  locationButton: {
    backgroundColor: ORANGE,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  locationButtonText: {
    color: TEXT,
    fontSize: 16,
    fontWeight: '900',
  },
  card: {
    backgroundColor: CARD,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 16,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 9,
  },
  sectionHeaderBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    color: TEXT,
    fontSize: 17,
    fontWeight: '900',
  },
  paragraph: {
    color: MUTED,
    fontSize: 14,
    lineHeight: 21,
  },
  totalPlayers: {
    color: MUTED,
    fontSize: 13,
    fontWeight: '700',
  },
  teamsContainer: {
    gap: 12,
  },
  teamBox: {
    backgroundColor: CARD_SOFT,
    borderRadius: 14,
    padding: 13,
  },
  pendingPlayersBox: {
    backgroundColor: CARD_SOFT,
    borderRadius: 14,
    padding: 13,
    marginTop: 12,
  },
  teamTitle: {
    color: ORANGE,
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  playerText: {
    color: TEXT,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 5,
  },
  emptyTeamText: {
    color: MUTED,
    fontSize: 14,
    fontStyle: 'italic',
  },
  rule: {
    color: MUTED,
    fontSize: 14,
    lineHeight: 22,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
    paddingVertical: 9,
  },
  entryText: {
    color: TEXT,
    fontSize: 14,
    fontWeight: '800',
  },
  entryMuted: {
    color: MUTED,
    fontSize: 14,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statBox: {
    width: '48%',
    backgroundColor: CARD_SOFT,
    borderRadius: 14,
    padding: 12,
  },
  statValue: {
    color: TEXT,
    fontSize: 18,
    fontWeight: '900',
    marginTop: 4,
  },
  personalStatsTitle: {
    color: ORANGE,
    fontSize: 15,
    fontWeight: '900',
    marginTop: 16,
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  entryInfo: {
    flex: 1,
    paddingRight: 10,
  },
  entryAssigned: {
    color: '#39D98A',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  entryReservedBy: {
    color: ORANGE,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  entryUnassigned: {
    color: '#f4c95d',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  entryActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  assignMeButton: {
    backgroundColor: ORANGE,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  assignMeButtonText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '900',
  },
  assignShareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  assignShareButtonText: {
    color: TEXT,
    fontSize: 11,
    fontWeight: '800',
  },
  cancelEntryButton: {
    borderWidth: 1,
    borderColor: '#ff3b30',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  cancelEntryButtonText: {
    color: '#ff3b30',
    fontSize: 13,
    fontWeight: '900',
  },
});
