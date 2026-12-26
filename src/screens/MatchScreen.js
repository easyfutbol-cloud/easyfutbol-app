import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, StatusBar, TouchableOpacity, ActivityIndicator, Alert, ImageBackground, Image, ScrollView, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, layout, radii, spacing, typography } from '../theme';
import { goBackOrFallback } from '../utils/navigation';
import { api } from '../api/client';
import { DEFAULT_AVATAR } from '../utils/defaultAvatar';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { registerForPushNotificationsAsync } from '../utils/notifications';
import InviteFriendsModal from '../components/social/InviteFriendsModal';
import PlayerPreviewModal from '../components/social/PlayerPreviewModal';
import TeamDuel from '../components/matches/TeamDuel';
import AssignTicketsModal from '../components/AssignTicketsModal';
import MatchInviteCard from '../components/matches/MatchInviteCard';
import BookingInviteModal from '../components/matches/BookingInviteModal';
import { formatInviteWhen, inviteByWhatsApp, shareMatchLink, trackMatchLink } from '../utils/matchInvite';
import MyMatchBanner from '../components/matches/MyMatchBanner';
import TeamLineups from '../components/matches/TeamLineups';
import TeamChangeCard from '../components/matches/TeamChangeCard';
import BookingBar from '../components/matches/BookingBar';
import { capitalizeFirst, pickAvailableShirt } from '../utils/matchDetail';


const MAX_TICKETS_PER_PURCHASE = 8;
const EASY_PASS_COST = 1;

const SUPPORT_WHATSAPP_NUMBER = '34659152445';
const SUPPORT_PHONE_DISPLAY = '+34 659 152 445';

const EASYPASS_LOGO = require('../../assets/easypass-logo.png');


const pitchImage = {
  uri: 'https://images.pexels.com/photos/399187/football-pitch-sport-play-399187.jpeg?auto=compress&cs=tinysrgb&w=1200',
};

const defaultPlayerAvatar = DEFAULT_AVATAR;

const normalizeFieldKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const FIELD_CONFIGS = {
  canterac: {
    image: {
      uri: 'https://easyfutbol.es/wp-content/uploads/2025/08/CANTERAC.jpeg',
    },
    arrivalInstructions:
      'El acceso al campo de Canterac se realiza por la entrada principal del complejo. Recomendamos llegar 10 minutos antes para organizar equipos y camisetas.',
  },
  la_rondilla: {
    image: {
      uri: 'https://images.pexels.com/photos/399187/football-pitch-sport-play-399187.jpeg?auto=compress&cs=tinysrgb&w=1200',
    },
    arrivalInstructions:
      'El partido se juega en La Rondilla. Entra por el acceso principal y busca la zona de campos de fútbol. Recomendamos llegar con unos minutos de margen.',
  },
  ribera_de_castilla: {
    image: {
      uri: 'https://easyfutbol.es/wp-content/uploads/2025/08/RIBERA-DE-CASTILLA.jpeg',
    },
    arrivalInstructions:
      'El partido se juega en Ribera de Castilla. Recomendamos llegar 10 minutos antes para organizar equipos y camisetas.',
  },
};

const getFieldConfig = (fieldName) => {
  const key = normalizeFieldKey(fieldName);
  if (!key) return null;

  if (FIELD_CONFIGS[key]) return FIELD_CONFIGS[key];

  const matchedKey = Object.keys(FIELD_CONFIGS).find(
    (fieldKey) => key.includes(fieldKey) || fieldKey.includes(key)
  );

  return matchedKey ? FIELD_CONFIGS[matchedKey] : null;
};

export default function MatchScreen({ route, navigation }) {
  const matchId = route?.params?.matchId;
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [ticketType, setTicketType] = useState('white'); // 'white' | 'black'
  const [myTicketsCount, setMyTicketsCount] = useState(0);
  const [myTicketTypes, setMyTicketTypes] = useState([]);
  // Barra fija de reservar: se esconde cuando la tarjeta de reserva (o la lista de espera) ya se ve.
  const scrollRef = useRef(null);
  const sectionY = useRef({});
  const viewportH = useRef(0);
  const [barHidden, setBarHidden] = useState(false);
  const [attendeesVersion, setAttendeesVersion] = useState(0);
  const [myTicketsLoading, setMyTicketsLoading] = useState(true);
  const [reservedByName, setReservedByName] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [easyPassBalance, setEasyPassBalance] = useState(0);
  const [easyPassLoading, setEasyPassLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [waitlist, setWaitlist] = useState(null);
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [waitlistNow, setWaitlistNow] = useState(Date.now());

  const [attendees, setAttendees] = useState([]);
  const [attendeesLoading, setAttendeesLoading] = useState(true);
  const [inviteFriendsVisible, setInviteFriendsVisible] = useState(false);
  const [ticketsToAssign, setTicketsToAssign] = useState(null);
  const [bookingInvite, setBookingInvite] = useState(null);
  // Llegó desde un enlace /partido/<id> compartido: se mide la entrada y, si reserva, la reserva.
  const fromLink = route?.params?.src === 'link';
  const trackedLinkOpen = useRef(null);
  const [matchFriends, setMatchFriends] = useState([]);
  const [attendeeStatuses, setAttendeeStatuses] = useState({});
  const [previewPlayer, setPreviewPlayer] = useState(null);

  const attendeesNormalized = useMemo(() => {
    const apiBase = (api?.defaults?.baseURL || '').replace(/\/+$/, '');
    const assetBase = apiBase.replace(/\/api$/, '');

    // Normalizamos y a la vez evitamos duplicados por user_id (por si hay inscripciones duplicadas)
    const seen = new Set();
    const out = [];

    (attendees || []).forEach((a, idx) => {
      const userId = a.user_id ?? a.id ?? a.player_id ?? null;
      const username = a.username || a.user_login || a.handle || a.name || 'Jugador';
      let avatar = a.avatar_url || a.avatarUrl || a.avatar || '';

      // Si viene path relativo (/uploads/avatars/...), lo convertimos a URL absoluta
      if (avatar && avatar.startsWith('/')) {
        avatar = `${assetBase}${avatar}`;
      }

      // Key estable y única
      const stableId = userId != null ? String(userId) : `${username}-${idx}`;

      // Evitar duplicados por userId cuando exista
      if (userId != null) {
        if (seen.has(stableId)) return;
        seen.add(stableId);
      }

      const ticketColor = a.ticket_color || a.ticketColor || a.ticket_type || a.ticketType || 'orange';

      out.push({
        key: stableId,
        id: userId,
        username,
        avatar,
        rawAvatar: a.avatar_url || a.avatarUrl || a.avatar || '',
        ticketColor,
        isFriend: matchFriends.some((friend) => Number(friend.id) === Number(userId)),
        isPlus: Boolean(Number(a.is_plus || 0)),
        look: a.look || null,
        position: a.primary_position || null,
      });
    });

    return out;
  }, [attendees, matchFriends]);

  // Relación con cada apuntado, para poder añadirlo como amigo desde aquí.
  const attendeeIdsKey = attendeesNormalized.map((p) => p.id).filter(Boolean).join(',');
  useEffect(() => {
    if (!attendeeIdsKey || isGuest) { setAttendeeStatuses({}); return; }
    api.get('/social/statuses', { params: { ids: attendeeIdsKey } })
      .then((response) => setAttendeeStatuses(response.data?.statuses || {}))
      .catch(() => setAttendeeStatuses({}));
  }, [attendeeIdsKey, isGuest]);

  const addAttendee = async (player) => {
    setAttendeeStatuses((prev) => ({ ...prev, [player.id]: 'sent' }));
    try { await api.post('/social/requests', { user_id: player.id }); }
    catch (error) {
      setAttendeeStatuses((prev) => ({ ...prev, [player.id]: 'none' }));
      Alert.alert('Amigos', error.response?.data?.msg || 'No se pudo enviar la solicitud');
    }
  };

  useEffect(() => {
    if (!matchId) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        const res = await api.get(`/matches/${matchId}`);
        const data = res.data?.data;
        if (!cancelled) {
          setMatch(data);
        }
      } catch (e) {
        if (!cancelled) {
          console.log('Error cargando partido', e.message);
          Alert.alert('Error', 'No se ha podido cargar el partido');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    api.get(`/social/matches/${matchId}/friends`).then((response)=>setMatchFriends(response.data?.items||[])).catch(()=>setMatchFriends([]));

    return () => {
      cancelled = true;
    };
  }, [matchId]);

  useEffect(() => {
    if (!matchId) {
      setMyTicketsLoading(false);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const res = await api.get('/me/inscriptions');
        const payload = res.data;
        if (cancelled || !payload?.ok) return;

        const all = Array.isArray(payload.data) ? payload.data : payload.data?.inscriptions || [];
        const mid = Number(matchId);
        const forMatch = all.filter(
          (ins) => Number(ins.match_id) === mid && ins.status === 'confirmed'
        );
        const reserved = forMatch.find((ins) => ins.reserved_by_other);

        if (!cancelled) {
          setMyTicketsCount(forMatch.filter((ins) => !ins.reserved_by_other).length);
          setMyTicketTypes(forMatch.filter((ins) => !ins.reserved_by_other).map((ins) => ins.ticket_type));
          setReservedByName(reserved ? reserved.reserved_by_name || 'otro jugador' : null);
        }
      } catch (err) {
        if (!cancelled) {
          const status = err?.response?.status;

          if (status === 401 || status === 403) {
            setIsGuest(true);
            setMyTicketsCount(0);
          } else {
            console.log('Error cargando mis inscripciones', err?.message || err);
          }
        }
      } finally {
        if (!cancelled) {
          setMyTicketsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [matchId, attendeesVersion]);

  const loadEasyPassCredits = useCallback(async () => {
    try {
      setEasyPassLoading(true);
      const res = await api.get('/me/credits');
      const payload = res?.data;
      setIsGuest(false);
      setEasyPassBalance(Number(payload?.easyPassBalance ?? payload?.credits ?? 0));
    } catch (err) {
      const status = err?.response?.status;

      if (status === 401 || status === 403) {
        setIsGuest(true);
        setEasyPassBalance(0);
      } else {
        console.log('Error cargando EasyPass', err?.message || err);
        setEasyPassBalance(0);
      }
    } finally {
      setEasyPassLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEasyPassCredits();
  }, [loadEasyPassCredits]);

  useFocusEffect(
    useCallback(() => {
      loadEasyPassCredits();
    }, [loadEasyPassCredits])
  );

  const loadWaitlist = useCallback(async () => {
    if (!matchId || isGuest) return;
    try {
      const { data } = await api.get(`/matches/${matchId}/waitlist`);
      setWaitlist(data?.data || null);
    } catch (error) {
      if (![401, 403].includes(error?.response?.status)) {
        console.log('Error cargando lista de espera', error?.message || error);
      }
    }
  }, [matchId, isGuest]);

  useFocusEffect(useCallback(() => { loadWaitlist(); }, [loadWaitlist]));


  useEffect(() => {
    if (waitlist?.status !== 'offered') return undefined;
    setQuantity(1);
    const timer = setInterval(() => setWaitlistNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitlist?.status]);

  const confirmJoinWaitlist = async () => {
    try {
      setWaitlistLoading(true);
      const pushToken = await registerForPushNotificationsAsync();
      if (!pushToken) {
        Alert.alert(
          'Activa las notificaciones',
          'Las necesitamos para avisarte cuando tengas una plaza durante 30 minutos.',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }
      await api.post('/push/register-token', { pushToken, platform: Platform.OS });
      const { data } = await api.post(`/matches/${matchId}/waitlist`, {
        notifications_consent: true,
        easypass_hold_consent: true,
        ticketType,
      });
      setWaitlist(data?.data || null);
      loadEasyPassCredits();
      Alert.alert('Lista de espera', data?.msg || 'Te avisaremos cuando haya una plaza para ti.');
    } catch (error) {
      if (error?.response?.data?.code === 'NO_EASYPASS') {
        Alert.alert('Sin EasyPass', error.response.data.msg, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Comprar EasyPass', onPress: handleGoToEasyPass },
        ]);
        return;
      }
      Alert.alert('No se pudo entrar', error?.response?.data?.msg || 'Inténtalo de nuevo.');
    } finally {
      setWaitlistLoading(false);
    }
  };

  const handleJoinWaitlist = () => {
    const holdAmount = Math.max(1, Number(match?.easypass_cost || 1));
    Alert.alert(
      'Entrar en la lista de espera',
      `Te retendremos ${holdAmount} EasyPass${match?.location_name ? ` de ${match.location_name}` : ''} ahora mismo.\n\n`
        + '• Si se libera una plaza, entras automáticamente y te avisamos. Desde ese momento se aplica la política normal de cancelación.\n'
        + '• Puedes salir de la lista cuando quieras y recuperas el EasyPass al instante.\n'
        + '• Si no sale plaza 2 horas antes del partido, te lo devolvemos.\n'
        + '• Si hay mucha gente esperando puede salir otro partido después, y te avisaríamos en privado.\n'
        + '• Los usuarios Plus tienen prioridad.\n\n'
        + 'Necesitamos que tengas las notificaciones activadas.',
      [
        { text: 'Ahora no', style: 'cancel' },
        { text: `Retener ${holdAmount} y entrar`, onPress: confirmJoinWaitlist },
      ]
    );
  };

  const leaveWaitlist = async () => {
    try {
      setWaitlistLoading(true);
      const { data } = await api.delete(`/matches/${matchId}/waitlist`);
      setWaitlist(null);
      loadEasyPassCredits();
      if (data?.refundedEasyPass > 0) Alert.alert('Lista de espera', data.msg);
    } catch (error) {
      Alert.alert('No se pudo salir', error?.response?.data?.msg || 'Inténtalo de nuevo.');
    } finally {
      setWaitlistLoading(false);
    }
  };

  const handleLeaveWaitlist = () => {
    const held = Number(waitlist?.held_easypass || 0);
    Alert.alert(
      'Cancelar tu puesto',
      held > 0
        ? `Perderás tu puesto en la lista y te devolveremos ${held} EasyPass al instante.`
        : 'Perderás tu puesto en la lista de espera.',
      [
        { text: 'Seguir en la lista', style: 'cancel' },
        { text: 'Cancelar puesto', style: 'destructive', onPress: leaveWaitlist },
      ]
    );
  };

  const acceptExtraInvitation = async () => {
    try {
      setWaitlistLoading(true);
      const { data } = await api.post(`/waitlist/extra-invitations/${waitlist.extra_invitation.id}/accept`, { ticketType });
      setWaitlist(null);
      loadEasyPassCredits();
      Alert.alert('Partido extra', data?.msg || '¡Estás dentro!', [
        { text: 'Ver partido', onPress: () => navigation?.replace?.('Match', { matchId: data.matchId }) },
      ]);
    } catch (error) {
      Alert.alert('No se pudo aceptar', error?.response?.data?.msg || 'Inténtalo de nuevo.');
      loadWaitlist();
    } finally {
      setWaitlistLoading(false);
    }
  };

  const handleAcceptExtraInvitation = () => {
    Alert.alert(
      'Pasarte al partido extra',
      'Tu EasyPass retenido se usará en el partido extra y saldrás de esta lista de espera. Después se aplica la política normal de cancelación.',
      [
        { text: 'Ahora no', style: 'cancel' },
        { text: 'Aceptar', onPress: acceptExtraInvitation },
      ]
    );
  };

  const handleDeclineExtraInvitation = async () => {
    try {
      setWaitlistLoading(true);
      await api.post(`/waitlist/extra-invitations/${waitlist.extra_invitation.id}/decline`);
      await loadWaitlist();
    } catch (error) {
      Alert.alert('No se pudo rechazar', error?.response?.data?.msg || 'Inténtalo de nuevo.');
    } finally {
      setWaitlistLoading(false);
    }
  };

  const offerSecondsLeft = waitlist?.offer_expires_at
    ? Math.max(0, Math.floor((new Date(waitlist.offer_expires_at).getTime() - waitlistNow) / 1000))
    : 0;
  const offerMinutes = String(Math.floor(offerSecondsLeft / 60)).padStart(2, '0');
  const offerSeconds = String(offerSecondsLeft % 60).padStart(2, '0');

  useEffect(() => {
    if (!matchId) {
      setAttendeesLoading(false);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        setAttendeesLoading(true);

        // 1) Endpoint dedicado (recomendado)
        try {
          const res = await api.get(`/matches/${matchId}/attendees`);
          const payload = res?.data;
          if (!cancelled && payload?.ok) {
            setAttendees(payload.data?.attendees || []);
            return;
          }
        } catch (_) {
          // fallback abajo
        }

        // 2) Fallback: si el endpoint del partido ya incluye asistentes
        if (match?.attendees && Array.isArray(match.attendees)) {
          if (!cancelled) setAttendees(match.attendees);
          return;
        }

        if (!cancelled) setAttendees([]);
      } catch (e) {
        if (!cancelled) {
          console.log('Error cargando asistentes', e?.message || e);
          setAttendees([]);
        }
      } finally {
        if (!cancelled) setAttendeesLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [matchId, match?.attendees, attendeesVersion]);

  const fieldName = match?.field_name || match?.field || match?.fieldName || match?.venue || match?.location || match?.campo || '';
  const fieldConfig = getFieldConfig(fieldName);
  // Lo que el admin guarda en Campos manda; FIELD_CONFIGS queda solo de respaldo.
  const fieldImageUrl = match?.field_image_url
    ? (/^https?:\/\//i.test(match.field_image_url)
      ? match.field_image_url
      : `${String(api?.defaults?.baseURL || '').replace(/\/api\/?$/, '')}${match.field_image_url}`)
    : null;
  const fieldImage = fieldImageUrl ? { uri: fieldImageUrl } : fieldConfig?.image;
  const fieldAddress = String(match?.field_address || '').trim();
  const fieldMapsUrl = String(match?.field_maps_url || '').trim();
  const arrivalInstructions = String(match?.field_arrival_instructions || '').trim() || fieldConfig?.arrivalInstructions;
  const city = match?.city || '';
  const easyPassCost = match?.easypass_cost ?? EASY_PASS_COST;
  const hasAftergame =
    match?.has_aftergame === true ||
    match?.has_aftergame === 1 ||
    match?.aftergame === true ||
    match?.aftergame === 1 ||
    match?.aftergame_enabled === true ||
    match?.aftergame_enabled === 1;

  const capacity = match?.capacity ?? null;
  const spotsTaken = match?.spots_taken ?? 0;
  const isScheduled = match?.status === 'scheduled';
  const isOpen = match?.status === 'open';
  const isPayable = isScheduled || isOpen;
  const hasActiveWaitlistOffer = waitlist?.offer_active === true;
  const isFullByCapacity = match?.is_full === true || Number(match?.is_full) === 1 || (capacity !== null && spotsTaken >= capacity);
  const isFull = isFullByCapacity && !hasActiveWaitlistOffer;
  const hasWaitlistHold = waitlist?.status === 'waiting' && Number(waitlist?.held_easypass) > 0;
  const canPay = isPayable && !isFull && !paying && !hasWaitlistHold;

  const isAdmin = match?.is_admin === true;

  const handleGoToStats = () => {
    if (!matchId) return;
    // Navegamos a la pantalla de stats de admin pasando el id del partido
    navigation?.navigate('AdminMatchStats', { id: Number(matchId) });
  };

  const handleGoToEasyPass = () => {
    navigation?.navigate('EasyPass');
  };

  const handleGoToLogin = () => {
    navigation?.navigate('Access');
  };

  const handleGoToRegister = () => {
    navigation?.navigate('Access');
  };

  useEffect(() => {
    if (!fromLink || !matchId || trackedLinkOpen.current === matchId) return;
    trackedLinkOpen.current = matchId;
    trackMatchLink(matchId, 'app_open');
  }, [fromLink, matchId]);

  useEffect(() => {
    setTicketType((current) => pickAvailableShirt(current, match?.white_remaining, match?.black_remaining));
  }, [match?.white_remaining, match?.black_remaining]);

  // Tras un cambio de equipo: equipos, huecos y mi camiseta.
  const handleTeamChanged = () => {
    setAttendeesVersion((version) => version + 1);
    api.get(`/matches/${matchId}`).then((response) => response.data?.data && setMatch(response.data.data)).catch(() => {});
  };

  const isPrivateMatch = Number(match?.is_private) === 1;
  const inviteDetails = (spotsLeft) => ({
    matchId,
    title: match?.title,
    startsAt: match?.starts_at,
    place: [fieldName, city].filter((part, index, parts) => part && parts.findIndex((p) => String(p).toLowerCase() === String(part).toLowerCase()) === index).join(', '),
    spotsLeft,
  });

  const handleShareMatch = () => {
    if (!match) return;
    shareMatchLink(inviteDetails(isPayable ? match.spots_remaining : 0));
  };

  const handleInviteWhatsApp = (spotsLeft) => {
    if (!match) return;
    inviteByWhatsApp(inviteDetails(spotsLeft));
  };

  const openFriendsAfterBooking = () => {
    setBookingInvite(null);
    // En iOS un Modal solo se abre encima de otro si va dentro: se espera a que cierre.
    setTimeout(() => setInviteFriendsVisible(true), 450);
  };

  const handleOpenDirections = async () => {
    if (fieldMapsUrl) {
      try {
        await Linking.openURL(fieldMapsUrl);
        return;
      } catch {
        // si el enlace falla, buscamos por dirección
      }
    }
    const destination = fieldAddress || [fieldName, city].filter(Boolean).join(', ');
    if (!destination) return;
    const query = encodeURIComponent(destination);
    const url = Platform.OS === 'ios' ? `http://maps.apple.com/?q=${query}` : `https://www.google.com/maps/search/?api=1&query=${query}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Ubicación', 'No se ha podido abrir la aplicación de mapas.');
    }
  };

  const handleContactSupport = async () => {
    const text = encodeURIComponent(`Hola EasyFutbol, tengo una duda sobre el partido "${match?.title || ''}".`);
    try {
      await Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${text}`);
    } catch {
      Alert.alert('No se pudo abrir WhatsApp', `Puedes escribirnos al ${SUPPORT_PHONE_DISPLAY}.`);
    }
  };


  const totalEasyPassCost = quantity * easyPassCost;
  const canJoinWithEasyPass = easyPassBalance >= totalEasyPassCost;

  const handlePay = async () => {
    if (!matchId || !match) return;

    if (!isPayable) {
      Alert.alert('No disponible', 'Este partido ya no está disponible para reserva');
      return;
    }

    if (isFull) {
      Alert.alert('Partido completo', 'Este partido ya ha alcanzado el máximo de plazas');
      return;
    }

    if (isGuest) {
      Alert.alert(
        'Inicia sesión',
        'Inicia sesión o regístrate para apuntarte a este partido.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Iniciar sesión', onPress: () => navigation?.navigate('Access', { mode: 'login' }) },
          { text: 'Registrarme', onPress: () => navigation?.navigate('Access', { mode: 'register' }) },
        ]
      );
      return;
    }

    if (easyPassBalance < totalEasyPassCost) {
      Alert.alert(
        'Sin EasyPass',
        `No tienes ${totalEasyPassCost} EasyPass disponibles para reservar ${quantity} plaza${quantity > 1 ? 's' : ''}. Compra más EasyPass para continuar.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Comprar EasyPass', onPress: handleGoToEasyPass },
        ]
      );
      return;
    }

    try {
      setPaying(true);

      const res = await api.post(`/matches/${matchId}/join-with-easypass`, {
        ticketType,
        quantity,
      });
      const data = res?.data;

      if (!data?.ok) {
        const msg = data?.msg || 'No se ha podido completar la reserva con EasyPass';
        Alert.alert('Error', msg);
        return;
      }

      setEasyPassBalance((prev) => Math.max(Number(prev || 0) - totalEasyPassCost, 0));
      loadEasyPassCredits();
      setMyTicketsCount((prev) => Number(prev || 0) + quantity);
      setMatch((prev) => {
        if (!prev) return prev;
        const currentSpots = Number(prev.spots_taken || 0);
        return {
          ...prev,
          spots_taken: currentSpots + quantity,
          ...(prev.spots_remaining != null ? { spots_remaining: Math.max(0, Number(prev.spots_remaining) - quantity) } : {}),
          ...(ticketType === 'white' && prev.white_remaining != null ? { white_remaining: Math.max(0, Number(prev.white_remaining) - quantity) } : {}),
          ...(ticketType === 'black' && prev.black_remaining != null ? { black_remaining: Math.max(0, Number(prev.black_remaining) - quantity) } : {}),
        };
      });
      setMyTicketTypes((prev) => [...prev, ...Array(quantity).fill(ticketType)]);
      setAttendeesVersion((version) => version + 1);
      if (fromLink) trackMatchLink(matchId, 'booking');

      if (Array.isArray(data?.tickets) && data.tickets.length) {
        setTicketsToAssign(data.tickets);
      } else if (isPrivateMatch) {
        Alert.alert(
          'Reserva confirmada',
          `Te has inscrito al partido con ${quantity} plaza${quantity > 1 ? 's' : ''} usando ${totalEasyPassCost} EasyPass.`
        );
      } else {
        const leftBefore = match?.spots_remaining != null
          ? Number(match.spots_remaining)
          : Number(match?.capacity || 0) - Number(match?.spots_taken || 0);
        setBookingInvite({ quantity, cost: totalEasyPassCost, spotsLeft: Math.max(0, leftBefore - quantity) });
      }
    } catch (e) {
      const status = e?.response?.status;

      if (status === 401 || status === 403) {
        setIsGuest(true);
        Alert.alert(
          'Inicia sesión',
          'Inicia sesión o regístrate para apuntarte a este partido.',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Iniciar sesión', onPress: () => navigation?.navigate('Access', { mode: 'login' }) },
            { text: 'Registrarme', onPress: () => navigation?.navigate('Access', { mode: 'register' }) },
          ]
        );
      } else {
        console.log('Error usando EasyPass', e?.response?.data || e.message || e);
        const msg = e?.response?.data?.msg || 'No se ha podido completar la reserva con EasyPass';
        Alert.alert('Error', msg);
      }
    } finally {
      setPaying(false);
    }
  };

  if (!matchId) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <Text style={styles.loading}>No se ha encontrado el partido.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color={colors.orange} />
        <Text style={styles.loading}>Cargando partido...</Text>
      </View>
    );
  }

  if (!match) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <Text style={styles.loading}>No se ha encontrado el partido.</Text>
      </View>
    );
  }

  const startsAt = match.starts_at;
  const dateObj = startsAt ? new Date(startsAt) : null;
  const dateLabel = dateObj ? dateObj.toLocaleString('es-ES') : '';
  const dateLabelNice = dateObj
    ? dateObj.toLocaleDateString('es-ES', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    : '';
  const timeLabel = dateObj
    ? dateObj.toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
  const remainingSpots =
    hasActiveWaitlistOffer
      ? 1
      : match?.spots_remaining != null
      ? Math.max(Number(match.spots_remaining), 0)
      : capacity != null
      ? Math.max(capacity - spotsTaken, 0)
      : null;

  const alreadyIn = myTicketTypes.length > 0 || !!reservedByName;
  const barMode = isGuest
    ? 'guest'
    : isFull && !waitlist?.joined
    ? 'full'
    : isPayable && !isFull && !hasWaitlistHold
    ? 'book'
    : null;
  const barTarget = barMode === 'guest' ? 'login' : barMode === 'full' ? 'waitlist' : 'reservation';
  const showBar = !!barMode && !alreadyIn && !myTicketsLoading && !barHidden;
  const updateBarHidden = (scrollY) => {
    const targetY = sectionY.current[barTarget];
    const hidden = targetY != null && scrollY + viewportH.current > targetY + 80;
    setBarHidden((prev) => (prev === hidden ? prev : hidden));
  };
  const scrollToSection = (name) => {
    const y = sectionY.current[name];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
  };
  const onSectionLayout = (name) => (event) => { sectionY.current[name] = event.nativeEvent.layout.y; };
  const occupancy = capacity ? Math.min(1, spotsTaken / capacity) : 0;
  const colorLeft = ticketType === 'black' ? match.black_remaining : match.white_remaining;
  const maxBarQuantity = Math.max(1, Math.min(MAX_TICKETS_PER_PURCHASE, remainingSpots ?? MAX_TICKETS_PER_PURCHASE, colorLeft ?? MAX_TICKETS_PER_PURCHASE));
  const changeBarQuantity = (next) => setQuantity(Math.max(1, Math.min(maxBarQuantity, next)));
  const pickBarShirt = (value) => {
    setTicketType(value);
    const left = value === 'black' ? match.black_remaining : match.white_remaining;
    if (left != null) setQuantity((current) => Math.max(1, Math.min(current, Number(left) || 1)));
  };

  const organizerPhoto = match?.organizer_photo_url
    ? (/^https?:\/\//i.test(match.organizer_photo_url)
      ? match.organizer_photo_url
      : `${String(api?.defaults?.baseURL || '').replace(/\/api\/?$/, '')}${match.organizer_photo_url}`)
    : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, showBar && { paddingBottom: barMode === 'book' ? 180 : 96 }]}
        onLayout={(event) => { viewportH.current = event.nativeEvent.layout.height; }}
        onScroll={(event) => updateBarHidden(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={64}
      >

      <TouchableOpacity
        style={styles.backButton}
        onPress={() => goBackOrFallback(navigation, 'Matchs')}
        accessibilityRole="button"
        accessibilityLabel="Volver a próximos partidos"
      >
        <Text style={styles.backButtonIcon}>‹</Text>
        <Text style={styles.backButtonLabel}>Próximos partidos</Text>
      </TouchableOpacity>

      <Text style={styles.matchEyebrow}>{`PARTIDO · ${String(match.location_name || city || 'EasyFutbol').toUpperCase()}`}</Text>
      <Text style={styles.title}>{match.title}</Text>

      <View style={styles.heroCard}>
        <ImageBackground
          source={fieldImage || pitchImage}
          style={styles.heroBg}
          imageStyle={styles.heroImage}
        >
          <LinearGradient
            colors={['rgba(5,7,10,0.12)', 'rgba(5,7,10,0.94)']}
            style={styles.heroContent}
          >
            {!!dateLabelNice && (
              <Text style={styles.heroDate}>{capitalizeFirst(dateLabelNice)}</Text>
            )}
            {!!timeLabel && <Text style={styles.heroTime}>{timeLabel}</Text>}
            {!!(fieldName || city) && (
              <Text style={styles.heroLocation}>
                {[fieldName, city].filter(Boolean).join(' · ')}
              </Text>
            )}

          </LinearGradient>
        </ImageBackground>
      </View>

      <MyMatchBanner ticketTypes={myTicketTypes} reservedByName={reservedByName} startsAt={match.starts_at} durationMin={match.duration_min} />
      <TeamChangeCard
        matchId={matchId}
        enabled={!isGuest && alreadyIn}
        currentColor={myTicketTypes.length === 1 ? myTicketTypes[0] : null}
        refreshKey={attendeesVersion}
        onChanged={handleTeamChanged}
        onPlus={() => navigation.navigate('Plus')}
      />
      <View style={styles.matchSummary}>
        <View style={styles.occupancyTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.occupancyFill, { width: `${Math.round(occupancy * 100)}%` }, occupancy >= 1 && styles.occupancyFull]} />
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>COSTE</Text>
          <Text style={styles.summaryValue}>{easyPassCost}</Text>
          <Text style={styles.summaryUnit}>EasyPass</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>DISPONIBLES</Text>
          <Text style={[styles.summaryValue, remainingSpots === 0 && styles.summaryValueFull]}>
            {remainingSpots ?? '—'}
          </Text>
          <Text style={styles.summaryUnit}>plazas</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>OCUPACIÓN</Text>
          <Text style={styles.summaryValue}>{spotsTaken}</Text>
          <Text style={styles.summaryUnit}>de {capacity ?? '—'}</Text>
        </View>
      </View>
      {!isPrivateMatch && isPayable && !hasWaitlistHold && !hasActiveWaitlistOffer && (
        <MatchInviteCard
          spotsLeft={remainingSpots}
          onWhatsApp={() => handleInviteWhatsApp(remainingSpots)}
          onFriends={isGuest ? null : () => setInviteFriendsVisible(true)}
          style={{ marginTop: spacing(0.5) }}
        />
      )}
      {!!match.organizer_name && (
        <View style={styles.organizerCard}>
          {organizerPhoto ? (
            <Image source={{ uri: organizerPhoto }} style={styles.organizerPhoto} accessibilityIgnoresInvertColors />
          ) : (
            <View style={[styles.organizerPhoto, styles.organizerPhotoEmpty]}><Ionicons name="person" size={24} color={colors.textSubtle} /></View>
          )}
          <View style={styles.practicalCopy}>
            <Text style={styles.practicalEyebrow}>ORGANIZADO POR</Text>
            <Text style={styles.organizerName}>{match.organizer_name}</Text>
            <Text style={styles.practicalCity}>Gestiona el partido y te recibe en el campo</Text>
          </View>
        </View>
      )}
      <View style={styles.practicalCard}>
        <View style={styles.practicalHeader}>
          <View style={styles.practicalIcon}><Ionicons name="location-outline" size={21} color={colors.orange} /></View>
          <View style={styles.practicalCopy}>
            <Text style={styles.practicalEyebrow}>INFORMACIÓN PRÁCTICA</Text>
            <Text style={styles.practicalTitle}>{fieldName || 'Ubicación del partido'}</Text>
            {!!(fieldAddress || city) && <Text style={styles.practicalCity}>{fieldAddress || city}</Text>}
          </View>
        </View>
        <Text style={styles.practicalText}>{arrivalInstructions || 'Recomendamos llegar 10 minutos antes para encontrar el campo y organizar el partido con tranquilidad.'}</Text>
        <View style={styles.practicalActions}>
          {!!(fieldName || city) && <TouchableOpacity onPress={handleOpenDirections} style={styles.practicalPrimary}><Ionicons name="navigate-outline" size={16} color="#0d0d0f"/><Text style={styles.practicalPrimaryText}>Cómo llegar</Text></TouchableOpacity>}
          <TouchableOpacity onPress={handleShareMatch} style={styles.practicalSecondary}><Ionicons name="share-social-outline" size={16} color={colors.white}/><Text style={styles.practicalSecondaryText}>Compartir</Text></TouchableOpacity>
          <TouchableOpacity onPress={handleContactSupport} style={styles.practicalSecondary}><Ionicons name="logo-whatsapp" size={16} color="#25D366"/><Text style={styles.practicalSecondaryText}>Dudas</Text></TouchableOpacity>
        </View>
      </View>
      {hasAftergame && (
        <View style={styles.aftergameCard}>
          <Text style={styles.aftergameTitle}>Aftergame incluido</Text>
          <Text style={styles.aftergameText}>
            Este partido incluye ofertas especiales del aftergame para los jugadores.
          </Text>
        </View>
      )}

      <View style={styles.attendeesSectionCard}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
          <View style={{flex:1,marginRight:spacing(1)}}>
            <Text style={[styles.attendeesSectionTitle,{marginBottom:0}]} numberOfLines={1}>Jugadores apuntados</Text>
            {matchFriends.length ? <Text style={{color:colors.orange,fontSize:12,fontWeight:'800',marginTop:2}}>{`${matchFriends.length} ${matchFriends.length === 1 ? 'amigo' : 'amigos'} en el partido`}</Text> : null}
          </View>
          {!isGuest && <TouchableOpacity onPress={()=>setInviteFriendsVisible(true)} style={{backgroundColor:'rgba(255,90,0,.16)',borderRadius:12,paddingHorizontal:12,paddingVertical:8}} accessibilityRole="button"><Text style={{color:colors.orange,fontWeight:'900',fontSize:12}}>Invitar</Text></TouchableOpacity>}
        </View>

      {attendeesLoading && attendeesNormalized.length === 0 ? (
        <View style={styles.attendeesLoadingRow}>
          <ActivityIndicator size="small" color={colors.orange} />
          <Text style={styles.attendeesLoadingText}>Cargando jugadores...</Text>
        </View>
      ) : attendeesNormalized.length === 0 ? (
        <Text style={styles.meta}>Aún no hay jugadores confirmados.</Text>
      ) : (
        <TeamLineups
          players={attendeesNormalized}
          whiteLeft={isPayable ? match.white_remaining : 0}
          blackLeft={isPayable ? match.black_remaining : 0}
          statusFor={(id) => attendeeStatuses[id]}
          onOpen={(p) => navigation.navigate('PlayerSocialProfile', { userId: p.id })}
          onLongPress={isGuest ? null : (p) => setPreviewPlayer(p)}
          onAdd={isGuest ? null : addAttendee}
          onPickSlot={!isPayable || isFull || isPrivateMatch && alreadyIn ? null : alreadyIn ? () => handleInviteWhatsApp(remainingSpots) : (color) => { setTicketType(color); scrollToSection('reservation'); }}
        />
      )}
      <TeamDuel matchId={matchId} enabled={!isGuest && attendeesNormalized.length >= 6} refreshKey={attendeesNormalized.map((p) => `${p.id}${p.ticketColor}`).join(',')} style={{ marginTop: spacing(2) }} />
      <InviteFriendsModal visible={inviteFriendsVisible} onClose={()=>setInviteFriendsVisible(false)} matchId={matchId}/>
      <PlayerPreviewModal
        player={previewPlayer}
        onClose={()=>setPreviewPlayer(null)}
        friendStatus={previewPlayer?.isFriend?'friend':attendeeStatuses[previewPlayer?.id]}
        onAddFriend={addAttendee}
        onOpenProfile={(player)=>{ setPreviewPlayer(null); navigation.navigate('PlayerSocialProfile',{userId:player.id}); }}
      />
      <BookingInviteModal
        visible={!!bookingInvite}
        quantity={bookingInvite?.quantity}
        cost={bookingInvite?.cost}
        title={match?.title}
        when={formatInviteWhen(match?.starts_at)}
        spotsLeft={bookingInvite?.spotsLeft}
        onWhatsApp={() => { const left = bookingInvite?.spotsLeft; setBookingInvite(null); handleInviteWhatsApp(left); }}
        onFriends={openFriendsAfterBooking}
        onClose={() => setBookingInvite(null)}
      />
      <AssignTicketsModal visible={!!ticketsToAssign} tickets={ticketsToAssign} matchTitle={match?.title} onClose={() => setTicketsToAssign(null)} />
      </View>
      {isGuest ? (
        <View style={styles.loginPromptCard} onLayout={onSectionLayout('login')}>
          <Text style={styles.loginPromptTitle}>Inicia sesión para poder apuntarte</Text>
          <Text style={styles.loginPromptText}>
            Necesitas iniciar sesión o registrarte para reservar tu plaza en este partido y ver tus EasyPass disponibles.
          </Text>

          <View style={styles.guestActionsRow}>
            <TouchableOpacity
              style={[styles.easyPassBtn, styles.guestActionBtn, styles.guestActionBtnLeft]}
              onPress={handleGoToLogin}
              activeOpacity={0.85}
            >
              <Text style={styles.easyPassBtnText}>Iniciar sesión</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.easyPassBtn, styles.guestActionBtn]}
              onPress={handleGoToRegister}
              activeOpacity={0.85}
            >
              <Text style={styles.easyPassBtnText}>Registrarme</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <>
          {(isFull || waitlist?.joined) && (
            <LinearGradient onLayout={onSectionLayout('waitlist')} colors={waitlist?.status === 'offered' ? ['#49310A', '#1A160D'] : ['#1A2028', '#11151B']} style={styles.waitlistCard}>
              <View style={styles.waitlistHeader}>
                <View style={styles.waitlistIcon}>
                  <Text style={styles.waitlistIconText}>{waitlist?.status === 'offered' ? '⚡' : '🔔'}</Text>
                </View>
                <View style={styles.waitlistCopy}>
                  <Text style={styles.waitlistEyebrow}>{waitlist?.status === 'offered' ? 'PLAZA DISPONIBLE' : 'LISTA DE ESPERA'}</Text>
                  <Text style={styles.waitlistTitle}>
                    {waitlist?.status === 'offered' ? 'Es tu turno para reservar' : waitlist?.joined ? `Estás en la lista${waitlist.position ? ` · Puesto ${waitlist.position}` : ''}` : 'Te avisamos cuando haya sitio'}
                  </Text>
                </View>
              </View>
              <Text style={styles.waitlistText}>
                {waitlist?.status === 'offered'
                  ? `Esta plaza está reservada para ti durante ${offerMinutes}:${offerSeconds}. Completa la reserva antes de que termine el tiempo.`
                  : waitlist?.joined
                  ? hasWaitlistHold
                    ? `${waitlist.is_plus ? 'Tienes prioridad Plus. ' : ''}Tienes ${waitlist.held_easypass} EasyPass retenido. Si se libera una plaza entras automáticamente y te avisamos. Si no sale plaza ${waitlist.cutoff_hours || 2} horas antes del partido, te lo devolvemos.`
                    : `${waitlist.is_plus ? 'Tienes prioridad Plus. ' : ''}Recibirás una notificación cuando llegue tu turno y tendrás 30 minutos para apuntarte.`
                  : `Entra en la cola con ${Math.max(1, Number(match?.easypass_cost || 1))} EasyPass retenido: si se libera una plaza entras automáticamente, y si cancelas tu puesto lo recuperas. Los usuarios Plus tienen prioridad.`}
              </Text>
              {hasWaitlistHold && (
                <Text style={styles.waitlistNote}>Si hay mucha gente esperando puede salir otro partido después. Si es así, te avisaremos en privado.</Text>
              )}
              {!waitlist?.joined && (
                <View style={styles.waitlistColorRow}>
                  {[['white', 'Camiseta blanca'], ['black', 'Camiseta negra']].map(([value, label]) => (
                    <TouchableOpacity
                      key={value}
                      style={[styles.waitlistColorChip, ticketType === value && styles.waitlistColorChipActive]}
                      onPress={() => setTicketType(value)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: ticketType === value }}
                    >
                      <Text style={[styles.waitlistColorText, ticketType === value && styles.waitlistColorTextActive]}>{label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              {waitlist?.extra_invitation && (
                <View style={styles.waitlistExtraBox}>
                  <Text style={styles.waitlistEyebrow}>INVITACIÓN PRIVADA</Text>
                  <Text style={styles.waitlistTitle}>Sale un partido extra</Text>
                  <Text style={styles.waitlistText}>
                    {new Date(waitlist.extra_invitation.starts_at).toLocaleString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                    {waitlist.extra_invitation.field_name ? ` · ${waitlist.extra_invitation.field_name}` : ''}
                    {` · ${waitlist.extra_invitation.spots_remaining} plazas`}
                  </Text>
                  <TouchableOpacity style={styles.waitlistPrimaryButton} onPress={handleAcceptExtraInvitation} disabled={waitlistLoading}>
                    <Text style={styles.waitlistPrimaryText}>Aceptar con mi EasyPass retenido</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.waitlistSecondaryButton} onPress={handleDeclineExtraInvitation} disabled={waitlistLoading}>
                    <Text style={styles.waitlistSecondaryText}>No, sigo en la lista</Text>
                  </TouchableOpacity>
                </View>
              )}
              {!waitlist?.joined ? (
                <TouchableOpacity style={styles.waitlistPrimaryButton} onPress={handleJoinWaitlist} disabled={waitlistLoading}>
                  <Text style={styles.waitlistPrimaryText}>{waitlistLoading ? 'Activando…' : 'Entrar en la lista de espera'}</Text>
                </TouchableOpacity>
              ) : waitlist?.status !== 'offered' ? (
                <TouchableOpacity style={styles.waitlistSecondaryButton} onPress={handleLeaveWaitlist} disabled={waitlistLoading}>
                  <Text style={styles.waitlistSecondaryText}>{waitlistLoading ? 'Saliendo…' : 'Cancelar mi puesto en la lista'}</Text>
                </TouchableOpacity>
              ) : null}
            </LinearGradient>
          )}
          <View style={styles.reservationCard} onLayout={onSectionLayout('reservation')}>
          <Text style={styles.reservationEyebrow}>CONFIGURA TU RESERVA</Text>
          <Text style={styles.reservationTitle}>Tu plaza</Text>
          <Text style={styles.label}>Elige tu camiseta</Text>
          <View style={styles.shirtRow}>
            <TouchableOpacity
              style={[
                styles.shirtOption,
                ticketType === 'white' && styles.shirtOptionActive,
              ]}
              onPress={() => setTicketType('white')}
              disabled={!canPay}
              accessibilityRole="radio"
              accessibilityState={{ selected: ticketType === 'white', disabled: !canPay }}
            >
              <View style={styles.shirtIconWrapper}>
                <View
                  style={[
                    styles.shirtIconBody,
                    { backgroundColor: '#ffffff' },
                  ]}
                />
              </View>
              <Text style={styles.shirtOptionText}>Camiseta blanca</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.shirtOption,
                styles.shirtOptionLast,
                ticketType === 'black' && styles.shirtOptionActive,
              ]}
              onPress={() => setTicketType('black')}
              disabled={!canPay}
              accessibilityRole="radio"
              accessibilityState={{ selected: ticketType === 'black', disabled: !canPay }}
            >
              <View style={styles.shirtIconWrapper}>
                <View
                  style={[
                    styles.shirtIconBody,
                    { backgroundColor: '#000000' },
                  ]}
                />
              </View>
              <Text style={styles.shirtOptionText}>Camiseta negra</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Número de entradas</Text>
          <View style={styles.quantityRow}>
            <TouchableOpacity
              style={[styles.quantityButton, quantity <= 1 && styles.quantityButtonDisabled]}
              onPress={() => quantity > 1 && setQuantity(quantity - 1)}
              disabled={!canPay || quantity <= 1}
              accessibilityRole="button"
              accessibilityLabel="Reducir número de entradas"
            >
              <Text style={styles.quantityButtonText}>-</Text>
            </TouchableOpacity>

            <Text style={styles.quantityValue}>{quantity}</Text>

            <TouchableOpacity
              style={[
                styles.quantityButton,
                quantity >= Math.min(MAX_TICKETS_PER_PURCHASE, remainingSpots != null ? remainingSpots : MAX_TICKETS_PER_PURCHASE) && styles.quantityButtonDisabled,
              ]}
              onPress={() => {
                const maxByCapacity = remainingSpots != null ? remainingSpots : MAX_TICKETS_PER_PURCHASE;
                const nextMax = Math.min(MAX_TICKETS_PER_PURCHASE, maxByCapacity);
                if (quantity < nextMax) {
                  setQuantity(quantity + 1);
                }
              }}
              disabled={
                !canPay ||
                quantity >= Math.min(MAX_TICKETS_PER_PURCHASE, remainingSpots != null ? remainingSpots : MAX_TICKETS_PER_PURCHASE)
              }
              accessibilityRole="button"
              accessibilityLabel="Aumentar número de entradas"
            >
              <Text style={styles.quantityButtonText}>+</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.meta}>
            Coste total: {totalEasyPassCost} EasyPass
          </Text>
          {match.white_remaining != null && match.black_remaining != null && (
            <Text style={styles.meta}>
              Quedan {match.white_remaining} blancas 
              · {match.black_remaining} negras
            </Text>
          )}

          {!!match.description && (
            <Text style={[styles.meta, { marginTop: spacing(2) }]}>
              {match.description}
            </Text>
          )}

          <TouchableOpacity
            style={styles.btn}
            onPress={handlePay}
            disabled={!canPay}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canPay, busy: paying }}
          >
            <Text style={styles.btnText}>
              {!isPayable
                ? 'No disponible'
                : isFull
                ? 'Partido completo'
                : paying
                ? 'Reservando...'
                : canJoinWithEasyPass
                ? `Reservar ${quantity} plaza${quantity > 1 ? 's' : ''} por ${totalEasyPassCost} EasyPass`
                : `Comprar EasyPass (${totalEasyPassCost}) para reservar`}
            </Text>
          </TouchableOpacity>
          </View>

          <View style={styles.easyPassCard}>
            <View style={styles.easyPassHeader}>
              <Image source={EASYPASS_LOGO} style={styles.easyPassLogo} resizeMode="contain" />
              <Text style={styles.easyPassTitle}>Tus EasyPass</Text>
            </View>
            <Text style={styles.easyPassValue}>
              {easyPassLoading ? 'Cargando...' : easyPassBalance}
            </Text>
            <Text style={styles.easyPassHint}>
              {easyPassLoading
                ? 'Estamos consultando tu saldo'
                : easyPassBalance > 0
                ? `Tienes ${easyPassBalance} EasyPass. Esta reserva cuesta ${totalEasyPassCost} EasyPass para ${quantity} plaza${quantity > 1 ? 's' : ''}.`
                : 'Compra más EasyPass para reservar tus próximos partidos más rápido.'}
            </Text>

            <TouchableOpacity
              style={styles.easyPassBtn}
              onPress={handleGoToEasyPass}
              activeOpacity={0.85}
            >
              <Text style={styles.easyPassBtnText}>Comprar más EasyPass</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {isAdmin && (
        <TouchableOpacity
          style={[
            styles.btn,
            {
              marginTop: spacing(1.5),
              backgroundColor: '#222',
              borderWidth: 1,
              borderColor: colors.orange,
            },
          ]}
          onPress={handleGoToStats}
        >
          <Text style={[styles.btnText, { color: colors.white }]}>
            Ver estadísticas (admin)
          </Text>
        </TouchableOpacity>
      )}

      </ScrollView>
      <BookingBar
        visible={showBar}
        mode={barMode}
        ticketType={ticketType}
        onPickType={pickBarShirt}
        whiteLeft={match.white_remaining}
        blackLeft={match.black_remaining}
        quantity={quantity}
        maxQuantity={maxBarQuantity}
        onChangeQuantity={changeBarQuantity}
        cost={totalEasyPassCost}
        canAfford={canJoinWithEasyPass}
        paying={paying}
        onBook={handlePay}
        onWaitlist={() => scrollToSection('waitlist')}
        onLogin={handleGoToLogin}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  attendeeAdd: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3, backgroundColor: colors.orange, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 },
  attendeeAddText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  attendeeSentText: { color: '#7bcb90', fontSize: 9, fontWeight: '900', marginTop: 3 },
  container:{ flex:1, backgroundColor:'transparent', paddingHorizontal:spacing(2) },
  screenBgImage: {
    resizeMode: 'cover',
    opacity: 0.72,
  },
  screenOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5,7,10,0.82)',
  },
  scrollContent:{ width:'100%', maxWidth:layout.maxContentWidth, alignSelf:'center', paddingTop:spacing(1), paddingBottom:spacing(5) },
  backButton:{ minHeight:layout.minTouchTarget, alignSelf:'flex-start', flexDirection:'row', alignItems:'center', marginBottom:spacing(1.5) },
  backButtonIcon:{ color:colors.white, fontSize:32, lineHeight:34, fontWeight:'300', marginRight:spacing(0.5), marginTop:-2 },
  backButtonLabel:{ color:colors.textMuted, ...typography.caption },
  matchEyebrow:{ color:colors.orange, ...typography.overline, marginBottom:spacing(0.5) },
  title:{ color:colors.white, ...typography.title, marginBottom:spacing(2) },
  meta:{ color:colors.textMuted, ...typography.caption, marginBottom:spacing(0.5) },
  heroCard: {
    borderRadius: radii.large,
    overflow: 'hidden',
    marginBottom: spacing(2),
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroBg: {
    minHeight: 220,
    justifyContent: 'flex-end',
  },
  heroImage: {
    resizeMode: 'cover',
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5,7,10,0.48)',
  },
  heroContent: {
    flex: 1,
    minHeight: 220,
    justifyContent: 'flex-end',
    padding: spacing(2),
  },
  heroDate: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  heroTime: {
    color: colors.white,
    fontSize: 14,
    marginTop: 2,
  },
  heroLocation: {
    color: '#f5f5f5',
    fontSize: 13,
    marginTop: spacing(0.5),
  },
  matchSummary: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(20,20,24,0.55)',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.large,
    paddingVertical: spacing(2),
    marginBottom: spacing(1.5),
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing(0.5),
  },
  summaryDivider: {
    width: 1,
    backgroundColor: colors.border,
  },
  summaryLabel: {
    color: colors.textSubtle,
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '900',
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  summaryValue: {
    color: colors.orange,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '900',
    marginTop: spacing(0.25),
  },
  occupancyTrack: { position: 'absolute', left: spacing(2), right: spacing(2), bottom: 7, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.08)', overflow: 'hidden' },
  occupancyFill: { height: 4, borderRadius: 2, backgroundColor: colors.orange },
  occupancyFull: { backgroundColor: colors.danger },
  summaryValueFull: {
    color: colors.danger,
  },
  summaryUnit: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  aftergameCard: {
    backgroundColor: 'rgba(20,20,24,0.55)',
    borderWidth: 1,
    borderColor: colors.orange,
    borderRadius: radii.medium,
    padding: spacing(1.5),
    marginBottom: spacing(1.2),
  },
  aftergameTitle: {
    color: colors.orange,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: spacing(0.5),
  },
  aftergameText: {
    color: colors.white,
    fontSize: 13,
    lineHeight: 18,
  },
  reservationCard: {
    padding: spacing(2),
    marginTop: spacing(2),
    borderRadius: radii.large,
    backgroundColor: 'rgba(17,21,27,0.96)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  reservationEyebrow: {
    color: colors.orange,
    ...typography.overline,
  },
  reservationTitle: {
    color: colors.white,
    ...typography.heading,
    marginTop: spacing(0.5),
    marginBottom: spacing(0.5),
  },
  shirtIconWrapper: {
    marginBottom: spacing(0.5),
  },
  shirtIconBody: {
    width: 34,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#888',
  },
  label:{ color:colors.white, ...typography.bodyStrong, marginTop:spacing(2), marginBottom:spacing(1) },
  shirtRow:{ flexDirection:'row', marginBottom:spacing(1) },
  shirtOption:{
    flex:1,
    minHeight:96,
    paddingVertical:spacing(1.2),
    borderRadius:radii.medium,
    borderWidth:1,
    borderColor:colors.border,
    alignItems:'center',
    justifyContent: 'center',
    backgroundColor:'rgba(20,20,24,0.55)',
    marginRight:spacing(1),
  },
  shirtOptionLast:{
    marginRight:0,
  },
  shirtOptionActive:{
    borderColor:colors.orange,
    backgroundColor:colors.surfaceElevated,
  },
  shirtOptionText:{
    color:colors.white,
    fontWeight:'600',
    fontSize:14,
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing(1),
    marginBottom: spacing(2),
  },
  quantityButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  quantityButtonDisabled: {
    opacity: 0.4,
  },
  quantityButtonText: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '800',
  },
  quantityValue: {
    marginHorizontal: spacing(2),
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
  },
  infoText: {
    marginTop: spacing(1),
    textAlign: 'center',
    color: '#aaaaaa',
    fontSize: 13,
  },
  loginPromptCard: {
    marginTop: spacing(2),
    padding: spacing(2),
    borderRadius: radii.large,
    backgroundColor: 'rgba(20,20,24,0.55)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  loginPromptTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: spacing(0.75),
  },
  loginPromptText: {
    color: '#aaaaaa',
    fontSize: 13,
    lineHeight: 18,
  },
  easyPassCard: {
    marginTop: spacing(2),
    padding: spacing(2),
    borderRadius: radii.large,
    backgroundColor: 'rgba(20,20,24,0.55)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  waitlistCard:{ marginTop:spacing(2), padding:spacing(2), borderRadius:radii.large, borderWidth:1, borderColor:'rgba(255,176,32,0.30)' },
  waitlistHeader:{ flexDirection:'row', alignItems:'center', gap:spacing(1) },
  waitlistIcon:{ width:44, height:44, borderRadius:14, alignItems:'center', justifyContent:'center', backgroundColor:'rgba(255,176,32,0.14)' },
  waitlistIconText:{ fontSize:22 },
  waitlistCopy:{ flex:1 },
  waitlistEyebrow:{ color:colors.warning, ...typography.overline, fontSize:9 },
  waitlistTitle:{ color:colors.white, ...typography.bodyStrong, marginTop:2 },
  waitlistText:{ color:colors.textMuted, ...typography.body, marginTop:spacing(1) },
  waitlistNote:{ color:colors.textMuted, ...typography.body, fontSize:12, marginTop:spacing(1) },
  waitlistColorRow:{ flexDirection:'row', gap:spacing(1), marginTop:spacing(1.5) },
  waitlistColorChip:{ flex:1, minHeight:layout.minTouchTarget, alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:colors.border, borderRadius:radii.medium },
  waitlistColorChipActive:{ borderColor:colors.warning, backgroundColor:'rgba(255,176,32,0.14)' },
  waitlistColorText:{ color:colors.textMuted, ...typography.bodyStrong, fontSize:13 },
  waitlistColorTextActive:{ color:colors.white },
  waitlistExtraBox:{ marginTop:spacing(2), padding:spacing(1.5), borderRadius:radii.medium, borderWidth:1, borderColor:colors.warning, backgroundColor:'rgba(255,176,32,0.08)' },
  waitlistPrimaryButton:{ minHeight:layout.minTouchTarget, alignItems:'center', justifyContent:'center', backgroundColor:colors.warning, borderRadius:radii.medium, paddingHorizontal:spacing(1.5), marginTop:spacing(1.5) },
  waitlistPrimaryText:{ color:colors.black, ...typography.bodyStrong, fontWeight:'900', textAlign:'center' },
  waitlistSecondaryButton:{ minHeight:layout.minTouchTarget, alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:colors.border, borderRadius:radii.medium, paddingHorizontal:spacing(1.5), marginTop:spacing(1.5) },
  waitlistSecondaryText:{ color:colors.white, ...typography.bodyStrong },
  organizerCard:{ marginTop:spacing(2),padding:spacing(2),borderRadius:radii.large,backgroundColor:'#14171C',borderWidth:1,borderColor:colors.border,flexDirection:'row',alignItems:'center',gap:14 },
  organizerPhoto:{ width:56,height:56,borderRadius:28,backgroundColor:'#1d2128',borderWidth:2,borderColor:colors.orange },
  organizerPhotoEmpty:{ alignItems:'center',justifyContent:'center' },
  organizerName:{ color:colors.white,fontSize:17,fontWeight:'900',marginTop:2 },
  practicalCard:{ marginTop:spacing(2),padding:spacing(2),borderRadius:radii.large,backgroundColor:'#14171C',borderWidth:1,borderColor:colors.border },
  practicalHeader:{ flexDirection:'row',alignItems:'center',gap:spacing(1) },
  practicalIcon:{ width:42,height:42,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,90,0,.11)' },
  practicalCopy:{ flex:1 },
  practicalEyebrow:{ color:colors.orange,...typography.overline,fontSize:9 },
  practicalTitle:{ color:colors.white,...typography.bodyStrong,marginTop:2 },
  practicalCity:{ color:colors.textSubtle,...typography.caption,marginTop:2 },
  practicalText:{ color:colors.textMuted,...typography.caption,lineHeight:19,marginTop:spacing(1.25) },
  practicalActions:{ flexDirection:'row',gap:spacing(1),marginTop:spacing(1.5) },
  practicalPrimary:{ flex:1,minHeight:44,flexDirection:'row',gap:7,alignItems:'center',justifyContent:'center',borderRadius:radii.medium,backgroundColor:colors.orange },
  practicalPrimaryText:{ color:'#0d0d0f',fontSize:12,fontWeight:'900' },
  practicalSecondary:{ flex:1,minHeight:44,flexDirection:'row',gap:7,alignItems:'center',justifyContent:'center',borderRadius:radii.medium,borderWidth:1,borderColor:colors.border,backgroundColor:'#1B1E24' },
  practicalSecondaryText:{ color:colors.white,fontSize:12,fontWeight:'900' },
  easyPassHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing(0.75),
  },
  easyPassLogo: {
    width: 32,
    height: 32,
    marginRight: spacing(1),
  },
  easyPassTitle: {
    color: colors.orange,
    fontSize: 14,
    fontWeight: '800',
  },
  easyPassValue: {
    color: colors.white,
    fontSize: 28,
    fontWeight: '900',
  },
  easyPassHint: {
    color: '#aaaaaa',
    fontSize: 13,
    marginTop: spacing(0.5),
    lineHeight: 18,
  },
  easyPassBtn: {
    minHeight: layout.minTouchTarget,
    marginTop: spacing(1.5),
    backgroundColor: '#1b1b1b',
    borderWidth: 1,
    borderColor: colors.orange,
    paddingVertical: spacing(1.2),
    borderRadius: radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  easyPassBtnText: {
    color: colors.white,
    fontWeight: '800',
    fontSize: 14,
  },
  guestActionsRow: {
    flexDirection: 'row',
    marginTop: spacing(1.5),
  },
  guestActionBtn: {
    flex: 1,
    marginTop: 0,
  },
  guestActionBtnLeft: {
    marginRight: spacing(1),
  },
  loading:{ color:colors.gray, textAlign:'center', marginTop:spacing(4) },
  btn:{ minHeight:layout.minTouchTarget, backgroundColor:colors.orange, paddingVertical:spacing(1.5), borderRadius:radii.medium, alignItems:'center', justifyContent:'center', marginTop:spacing(3) },
  btnText:{ color:colors.black, fontWeight:'800', fontSize:16 },
  attendeesSectionCard: {
  marginTop: spacing(2),
  marginBottom: spacing(1.5),
  paddingTop: spacing(1.5),
  paddingBottom: spacing(1),
  paddingLeft: spacing(1.5),
  paddingRight: spacing(1.5),
  borderRadius: radii.large,
  backgroundColor: 'rgba(20,20,24,0.55)',
  borderWidth: 1,
  borderColor: colors.border,
},
attendeesSectionTitle: {
  color: colors.white,
  fontWeight: '800',
  fontSize: 16,
  marginBottom: spacing(1.2),
},
  attendeesLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing(1.5),
  },
  attendeesLoadingText: {
    color: '#aaaaaa',
    marginLeft: spacing(1),
    fontSize: 13,
  },
  attendeesRow: {
    paddingRight: spacing(1.5),
    paddingBottom: spacing(0.5),
  },
  attendeeCard: {
    width: 86,
    alignItems: 'center',
    marginRight: spacing(1),
  },
  attendeeAvatarOuter: {
    width: 62,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing(0.6),
    position: 'relative',
  },
  attendeeAvatarColorBorder: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 3,
    backgroundColor: 'transparent',
  },
  attendeeAvatarBorderWhite: {
    borderColor: '#ffffff',
  },
  attendeeAvatarBorderBlack: {
    backgroundColor: '#000000',
  },
  attendeeAvatarBorderOrange: {
    borderColor: colors.orange,
  },
  attendeeAvatarMixedBorder: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#555',
  },
  attendeeAvatarMixedHalfWhite: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  attendeeAvatarMixedHalfBlack: {
    flex: 1,
    backgroundColor: '#000000',
  },
  attendeeAvatarWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#111',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  attendeeAvatar: {
    width: 52,
    height: 52,
  },
  attendeeName: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    maxWidth: 86,
  },
  attendeeNamePlus: { color: '#D9DFE8' },
});
