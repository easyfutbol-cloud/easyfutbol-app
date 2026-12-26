import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api/client';
import { colors, layout, radii, spacing, typography } from '../theme';
import { goBackOrFallback } from '../utils/navigation';
import PlusShowcase from '../components/profile/PlusShowcase';
import PackOpening from '../components/profile/PackOpening';
import ReportTeaser from '../components/plus/ReportTeaser';
import { PlateArt } from '../components/plus/look/PlayerLook';
import TenurePath from '../components/plus/TenurePath';
import { PLUS } from '../components/plus/plusTheme';
import { markPackOpened, offeredPacks, openedPacks, markPacksOffered, pendingPacks, storedUser } from '../utils/cardPacks';
import { PLUS_CARD_KEY } from '../utils/weeklyCards';

const BENEFITS = [
  { icon: 'stats-chart-outline', title: 'Informe del jugador', text: 'Con quién ganas más, cuándo marcas y cómo vas de forma. Los porteros tienen su propio apartado.' },
  { icon: 'sparkles-outline', title: 'Carta y portada exclusivas', text: 'Una carta especial animada y su portada "Miembro desde", tuyas mientras seas Plus. Gana detalles a los 3, 6 y 12 meses.' },
  { icon: 'gift-outline', title: 'Sorteo de 5 EasyPass cada mes', text: 'Cada día 25 a las 16:00 la app sortea 5 EasyPass para un ganador entre los Plus. Entras automáticamente, sin hacer nada.' },
  { icon: 'ticket-outline', title: '1 EasyPass cada mes', text: 'Recíbelo automáticamente con cada renovación.' },
  { icon: 'pricetag-outline', title: '10% de descuento', text: 'Aplicado automáticamente al comprar packs de EasyPass.' },
  { icon: 'flash-outline', title: 'Prioridad en listas de espera', text: 'Tu solicitud Plus tendrá prioridad cuando se libere una plaza.' },
  { icon: 'swap-horizontal-outline', title: 'Pide cambiar de equipo', text: 'Si tus amigos están en el otro equipo, pide el cambio desde el partido. La app avisa a los demás y, si alguien acepta, os cambia.' },
  { icon: 'time-outline', title: 'Cancelación más flexible', text: 'Recupera tu EasyPass cancelando con más de 4 horas de antelación.' },
  { icon: 'shirt-outline', title: 'Vestuario', text: 'Placas y marcos animados, celebración de gol, contador en tu placa y títulos que se ganan jugando. Guarda tres conjuntos y gana la pieza del mes jugando dos partidos.' },
  { icon: 'star-outline', title: 'Identidad Plus', text: 'Tu nombre aparecerá en platino dentro de EasyFutbol.' },
];

// Bases del sorteo (el servidor lo hace solo: plusRaffleService.js).
const RAFFLE_RULES = [
  'Cada día 25 a las 16:00 (hora española) la app sortea, de forma totalmente aleatoria, 5 EasyPass entre los miembros Plus.',
  'Participan quienes son Plus sin interrupción desde al menos 5 días antes del sorteo (el día 20 a las 16:00) hasta el momento del sorteo. Si dejas de ser Plus en ese tiempo, aunque vuelvas, no entras ese mes.',
  'Hay un único ganador, que se lleva los 5 EasyPass. Se suman solos a su cuenta.',
  'El ganador recibe una notificación en la app a las 16:00 del día 25.',
];

// Próximo sorteo: este mes si aún no ha pasado el 25 a las 16:00 (hora de Madrid), si no el mes que viene.
function nextRaffleLabel(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
  const past = p.day > 25 || (p.day === 25 && p.hour >= 16);
  const month = past ? p.month % 12 : p.month - 1;
  const names = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `25 de ${names[month]} a las 16:00`;
}

// Tras pagar, Stripe tarda unos segundos en avisar al servidor.
const RETRY_MS = 2500;
const MAX_RETRIES = 8;
const euros = (cents) => `${(Number(cents || 0) / 100).toFixed(2).replace('.', ',')} €`;

const formatRenewalDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
};

export default function PlusScreen({ navigation }) {
  const [status, setStatus] = useState(null);
  const [plans, setPlans] = useState([]);
  const [currentPlan, setCurrentPlan] = useState(null);
  const [currentSubscription, setCurrentSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [locations, setLocations] = useState([]);
  // Sede a la que irá el EasyPass mensual: hay que elegirla siempre antes de suscribirse.
  const [selectedLocationId, setSelectedLocationId] = useState(null);

  const [member, setMember] = useState(null);
  const [teaser, setTeaser] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [showcaseKey, setShowcaseKey] = useState(0);
  const [pack, setPack] = useState(null); // la carta recién ganada, en su sobre
  const [checking, setChecking] = useState(false);
  const checkoutRef = useRef(false); // se abrió el pago y aún no es Plus
  const packBusy = useRef(false);

  const loadStatus = useCallback(async () => {
    let isMember = false;
    try {
      const [legacyResult, plansResult, subscriptionResult, locationsResult] = await Promise.allSettled([
        api.get('/plus/status'),
        api.get('/subscriptions/plans'),
        api.get('/subscriptions/me'),
        api.get('/easypass/locations'),
      ]);
      if (locationsResult.status === 'fulfilled') setLocations(locationsResult.value.data?.data || []);
      if (legacyResult.status === 'fulfilled') setStatus(legacyResult.value.data?.data || null);
      if (plansResult.status === 'fulfilled') setPlans(plansResult.value.data?.data || []);
      if (subscriptionResult.status === 'fulfilled') {
        setCurrentPlan(subscriptionResult.value.data?.data?.entitlements?.plan || null);
        setCurrentSubscription(subscriptionResult.value.data?.data?.subscription || null);
      }
      if (legacyResult.status === 'rejected' && plansResult.status === 'rejected') {
        throw legacyResult.reason;
      }
      isMember = Boolean(legacyResult.value?.data?.data?.is_plus || subscriptionResult.value?.data?.data?.entitlements?.plan);
      // Lo que falte aquí no impide usar la pantalla: el apartado no sale y ya está.
      if (isMember) setMember((await api.get('/plus/member').catch(() => null))?.data?.data || null);
      else setTeaser((await api.get('/plus/report').catch(() => null))?.data?.data || null);
    } catch (error) {
      Alert.alert('EasyFutbol Plus', error?.response?.data?.msg || 'No se pudo consultar tu suscripción.');
    } finally {
      setLoading(false);
    }
    return isMember;
  }, []);

  // Bienvenida: la carta Plus llega en su sobre amatista. Sale sola una vez.
  const offerPack = useCallback(async () => {
    if (packBusy.current) return;
    packBusy.current = true;
    try {
      const user = await storedUser();
      if (!user?.id) return;
      const { data } = await api.get('/weekly-cards/me');
      const seen = [...await openedPacks(user.id), ...await offeredPacks(user.id)];
      const item = pendingPacks(data?.cards, seen).find((card) => card.key === PLUS_CARD_KEY);
      if (!item) return;
      const profile = await api.get(`/player-profile/${user.id}`).then((res) => res.data?.user).catch(() => null);
      await markPacksOffered(user.id, [item.key]);
      setPack({ item, userId: user.id, equipped: data.equipped_card_key || null, player: { name: profile?.name || user.name, nickname: profile?.nickname || null, avatarUrl: profile?.avatar_url || user.avatar_url || null } });
    } catch {
      // Sin red: el sobre espera en el álbum.
    } finally {
      packBusy.current = false;
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    loadStatus().then((isMember) => { if (active && isMember) offerPack(); });
    return () => { active = false; };
  }, [loadStatus, offerPack]));

  // Al volver de pagar en Stripe la pantalla no cambia de foco: se consulta hasta que conste el alta.
  useEffect(() => {
    let timer = null;
    let tries = 0;
    const check = async () => {
      const isMember = await loadStatus();
      if (isMember) {
        checkoutRef.current = false;
        setChecking(false);
        setShowcaseKey((n) => n + 1);
        offerPack();
        return;
      }
      tries += 1;
      if (tries < MAX_RETRIES) timer = setTimeout(check, RETRY_MS);
      else setChecking(false); // no pagó: la próxima vuelta a la app no insiste
      if (tries >= MAX_RETRIES) checkoutRef.current = false;
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !checkoutRef.current) return;
      clearTimeout(timer);
      tries = 0;
      setChecking(true);
      check();
    });
    return () => { clearTimeout(timer); subscription?.remove?.(); };
  }, [loadStatus, offerPack]);

  const openStripeFlow = async (path, urlKey, body) => {
    try {
      setProcessing(true);
      const { data } = await api.post(path, body);
      const url = data?.[urlKey];
      if (!url) throw new Error('Stripe no devolvió un enlace válido');
      if (urlKey === 'checkout_url') checkoutRef.current = true;
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert('No se pudo continuar', error?.response?.data?.msg || error.message || 'Inténtalo de nuevo.');
    } finally {
      setProcessing(false);
    }
  };

  const changeLocation = () => {
    const options = locations.filter((item) => Number(item.id) !== Number(currentSubscription?.location_id));
    if (!options.length) return;
    Alert.alert(
      subscriptionLocationName ? 'Cambiar sede' : 'Elegir sede',
      `${subscriptionLocationName ? `Ahora tu EasyPass mensual va a ${subscriptionLocationName}. ` : ''}A partir de la próxima renovación irá a la sede que elijas. Los EasyPass que ya tienes no se mueven.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        ...options.map((location) => ({
          text: location.name,
          onPress: async () => {
            try {
              setProcessing(true);
              await api.patch('/subscriptions/me/location', { location_id: Number(location.id) });
              await loadStatus();
              Alert.alert('Sede actualizada', `Tu próximo EasyPass mensual irá a ${location.name}.`);
            } catch (error) {
              Alert.alert('No se pudo cambiar', error?.response?.data?.msg || 'Inténtalo de nuevo.');
            } finally {
              setProcessing(false);
            }
          },
        })),
      ]
    );
  };

  const updateRenewal = async (cancel) => {
    try {
      setProcessing(true);
      await api.post('/subscriptions/me/cancel', { cancel });
      await loadStatus();
      Alert.alert(
        cancel ? 'Suscripción cancelada' : 'Suscripción reactivada',
        cancel
          ? `No se te volverá a cobrar. Tus ventajas Plus siguen activas hasta ${renewalDate || 'el final del periodo pagado'}.`
          : 'Tu Plus se renovará automáticamente como siempre.'
      );
    } catch (error) {
      Alert.alert('No se pudo completar', error?.response?.data?.msg || 'Inténtalo de nuevo.');
    } finally {
      setProcessing(false);
    }
  };

  const confirmCancel = () => {
    Alert.alert(
      '¿Cancelar EasyFutbol Plus?',
      `No se renovará ni se te cobrará más. Mantendrás todas las ventajas hasta ${renewalDate || 'el final del periodo pagado'}.`,
      [
        { text: 'Mantener Plus', style: 'cancel' },
        { text: 'Cancelar suscripción', style: 'destructive', onPress: () => updateRenewal(true) },
      ]
    );
  };

  const renewalDate = formatRenewalDate(currentSubscription?.current_period_end || status?.current_period_end);
  // Plus regalado: no tiene suscripción de Stripe detrás, así que tiene inicio y fin fijos y no se renueva.
  const isGift = Boolean(status?.is_gift || (currentSubscription && !currentSubscription.stripe_subscription_id));
  const isCancelled = Boolean(currentSubscription?.cancel_at_period_end || status?.cancel_at_period_end);
  const subscriptionLocationName = locations.find((item) => Number(item.id) === Number(currentSubscription?.location_id))?.name;
  const selectedLocationName = locations.find((item) => Number(item.id) === Number(selectedLocationId))?.name;
  const giftStartDate = formatRenewalDate(currentSubscription?.current_period_start || status?.current_period_start);
  // Plus regalado sin caducidad (admins: plus:gift --permanent, hasta 2099)
  const isPermanentGift = isGift && new Date(currentSubscription?.current_period_end || status?.current_period_end || 0).getFullYear() >= 2099;
  const plan = plans.find((item) => item.code === 'plus') || { price_cents: 999, checkout_available: true };
  const isMember = Boolean(currentPlan || status?.is_plus);
  const suspended = Boolean(status?.plus_benefits_suspended);
  const warnings = Number(status?.fair_play_warnings || 0);
  const promo = plan.site_promo?.active && Number(plan.first_payment_cents) < Number(plan.price_cents);
  const canSubscribe = Boolean(selectedLocationId) && plan.checkout_available !== false && !processing;
  const monthly = Number(member?.easypass_received || 0);

  const stateText = suspended
    ? 'Has alcanzado 3 avisos este mes. Hasta el próximo mes podrás jugar comprando EasyPass normales, sin ventajas Plus.'
    : isPermanentGift
    ? 'Tienes EasyFutbol Plus permanente. No caduca, no se renueva y no se te cobrará nada.'
    : isGift
    ? `Te hemos regalado EasyFutbol Plus. Empieza el ${giftStartDate || 'día del regalo'} y termina el ${renewalDate || 'mismo día del mes siguiente'} a las 23:59. No se renueva ni se te cobrará nada.`
    : isCancelled
    ? `Tus ventajas estarán activas hasta ${renewalDate || 'el final del periodo'}.`
    : `Próxima renovación: ${renewalDate || 'según tu periodo de Stripe'}.`;

  const locker = (
    <TouchableOpacity onPress={() => navigation.navigate('PlusLocker')} activeOpacity={0.86} accessibilityRole="button" accessibilityLabel="Abrir el vestuario">
      <PlateArt plate="fuego" paint="amatista" fade animated radius={22} style={styles.locker}>
        <Text style={styles.cardTitle}>Vestuario</Text>
        <Text style={[styles.cardText, styles.lockerText]}>{isMember ? 'Tus tres conjuntos, celebración y contador' : 'Pruébate las placas y marcos animados'}</Text>
      </PlateArt>
    </TouchableOpacity>
  );

  const raffle = (
    <View style={styles.card}>
      <View style={styles.row}>
        <Ionicons name="gift" size={26} color={PLUS.accent} />
        <View style={styles.flex}>
          <Text style={styles.cardTitle}>Sorteo de 5 EasyPass</Text>
          <Text style={styles.cardText}>Entras sin hacer nada si llevas al menos 5 días siendo Plus. Próximo: {nextRaffleLabel()}.</Text>
        </View>
      </View>
      <TouchableOpacity style={styles.rulesToggle} onPress={() => setRulesOpen((open) => !open)} accessibilityRole="button" accessibilityState={{ expanded: rulesOpen }}>
        <Text style={styles.linkText}>Bases del sorteo</Text>
        <Ionicons name={rulesOpen ? 'chevron-up' : 'chevron-down'} size={18} color={PLUS.accent} />
      </TouchableOpacity>
      {rulesOpen ? RAFFLE_RULES.map((rule) => <Text key={rule} style={styles.rule}>{rule}</Text>) : null}
    </View>
  );

  const memberView = (
    <>
      <Text style={styles.title} accessibilityRole="header">EasyFutbol Plus</Text>
      <View style={styles.pill}><View style={[styles.dot, suspended && { backgroundColor: colors.danger }]} /><Text style={styles.pillText}>{suspended ? 'Ventajas suspendidas' : isGift ? 'Plus de regalo' : 'Plus activo'}</Text></View>
      {suspended ? <Text style={styles.warning}>{stateText}</Text> : null}
      {!suspended && warnings > 0 ? <Text style={styles.warning}>Llevas {warnings} de 3 avisos este mes. Con 3 se suspenden las ventajas hasta el mes siguiente.</Text> : null}
      <PlusShowcase key={showcaseKey} isMember />
      {locker}

      <TouchableOpacity style={styles.report} onPress={() => navigation.navigate('PlusReport')} activeOpacity={0.86} accessibilityRole="button">
        <LinearGradient colors={PLUS.hero} style={styles.reportInner}>
          <Ionicons name="stats-chart" size={28} color={PLUS.bright} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Informe del jugador</Text>
            <Text style={styles.cardText}>Tus goles, tus conexiones y tu forma</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={PLUS.accent} />
        </LinearGradient>
      </TouchableOpacity>

      {member ? <TenurePath months={member.months} next={member.next} /> : null}

      {member && (monthly > 0 || member.saved_cents > 0) ? (
        <View style={[styles.card, styles.facts]}>
          {monthly > 0 ? <View style={styles.flex}><Text style={styles.factValue}>{monthly}</Text><Text style={styles.cardText}>EasyPass recibidos con Plus</Text></View> : null}
          {member.saved_cents > 0 ? <View style={styles.flex}><Text style={styles.factValue}>{euros(member.saved_cents)}</Text><Text style={styles.cardText}>ahorrados en packs</Text></View> : null}
        </View>
      ) : null}

      {raffle}

      <Text style={styles.sectionTitle} accessibilityRole="header">Tu suscripción</Text>
      <View style={styles.card}>
        {suspended ? null : <Text style={styles.stateText}>{stateText}</Text>}
        {!isGift && currentSubscription ? (
          <View style={[styles.row, { marginTop: 14 }]}>
            <Text style={[styles.cardText, styles.flex]}>{subscriptionLocationName ? `Tu EasyPass de cada mes va a ${subscriptionLocationName}.` : 'Tu EasyPass de cada mes vale en cualquier ciudad.'}</Text>
            <TouchableOpacity style={styles.smallButton} onPress={changeLocation} disabled={processing || !locations.length} accessibilityRole="button"><Text style={styles.linkText}>{subscriptionLocationName ? 'Cambiar sede' : 'Elegir sede'}</Text></TouchableOpacity>
          </View>
        ) : null}
        {!isGift ? (
          <>
            <TouchableOpacity style={styles.manageButton} onPress={() => openStripeFlow(currentPlan ? '/subscriptions/portal' : '/plus/portal', 'portal_url')} disabled={processing} accessibilityRole="button">
              <Text style={styles.linkText}>{processing ? 'Abriendo Stripe…' : 'Gestionar pago y facturas'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelButton} onPress={isCancelled ? () => updateRenewal(false) : confirmCancel} disabled={processing} accessibilityRole="button">
              <Text style={isCancelled ? styles.linkText : styles.cancelText}>{isCancelled ? 'Reactivar renovación' : 'Cancelar suscripción'}</Text>
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    </>
  );

  const salesView = (
    <>
      <Text style={styles.title} accessibilityRole="header">EasyFutbol Plus</Text>
      <Text style={styles.subtitle}>Más ventajas para jugar más, ahorrar y tener una carta solo para socios.</Text>
      <PlusShowcase key={showcaseKey} isMember={false} />
      {locker}
      {teaser?.locked && teaser.teaser ? <ReportTeaser teaser={teaser.teaser} /> : null}

      <LinearGradient colors={PLUS.hero} style={styles.buy}>
        <Text style={styles.price}>{euros(plan.price_cents)}<Text style={styles.period}> / mes</Text></Text>
        {promo ? <Text style={styles.promo}>{plan.site_promo.label || 'Oferta'}: −{plan.site_promo.percent} %, primer mes a {euros(plan.first_payment_cents)}</Text> : null}
        <Text style={styles.cardText}>Sin permanencia. Se cobra hoy y se renueva cada mes el mismo día; puedes cancelar cuando quieras.</Text>
        <Text style={styles.cityLabel}>¿En qué sede juegas?</Text>
        <View style={styles.cityRow}>
          {locations.map((location) => {
            const isSelected = Number(location.id) === Number(selectedLocationId);
            return (
              <TouchableOpacity key={location.id} style={[styles.cityButton, isSelected && styles.cityButtonActive]} onPress={() => setSelectedLocationId(Number(location.id))} accessibilityRole="radio" accessibilityState={{ selected: isSelected }}>
                <Text style={[styles.cityButtonText, isSelected && { color: PLUS.ink }]}>{location.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={[styles.cardText, { marginTop: 10 }]}>{selectedLocationName ? `Tu EasyPass de cada mes irá a tu saldo de ${selectedLocationName}.` : 'Tu EasyPass de cada mes solo servirá en esa ciudad.'}</Text>
        <TouchableOpacity
          style={[styles.subscribe, !canSubscribe && { opacity: 0.45 }]}
          onPress={() => openStripeFlow('/subscriptions/plus/checkout', 'checkout_url', { location_id: selectedLocationId })}
          disabled={!canSubscribe} accessibilityRole="button" accessibilityState={{ disabled: !canSubscribe }}
        >
          {checking ? <ActivityIndicator color={PLUS.ink} /> : (
            <Text style={styles.subscribeText}>{processing ? 'Abriendo Stripe…' : plan.checkout_available === false ? 'Próximamente' : selectedLocationName ? `Hazte Plus en ${selectedLocationName}` : 'Elige tu sede'}</Text>
          )}
        </TouchableOpacity>
      </LinearGradient>
      {raffle}
    </>
  );

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.backButton} onPress={() => goBackOrFallback(navigation, 'Profile')} accessibilityRole="button">
          <Ionicons name="arrow-back" size={20} color={colors.white} />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        {loading ? <ActivityIndicator color={PLUS.accent} style={{ marginVertical: 60 }} /> : isMember ? memberView : salesView}

        {loading ? null : (
          <>
            <Text style={styles.sectionTitle} accessibilityRole="header">{isMember ? 'Lo que tienes por ser Plus' : 'Todo lo que incluye'}</Text>
            <View style={styles.card}>
              {BENEFITS.map((benefit, index) => (
                <View key={benefit.title} style={[styles.benefit, index > 0 && styles.benefitLine]}>
                  <Ionicons name={benefit.icon} size={23} color={PLUS.accent} />
                  <View style={styles.flex}>
                    <Text style={styles.benefitTitle}>{benefit.title}</Text>
                    <Text style={styles.cardText}>{benefit.text}</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        <Text style={styles.terms}>Suscripción mensual con renovación automática. El primer cobro se hace al contratar y cada renovación un mes después, el mismo día en que te diste de alta: si te apuntas el día 15, el siguiente cobro es el 15 del mes siguiente. Puedes cancelarla en cualquier momento desde esta pantalla; las ventajas siguen activas hasta el final del periodo pagado.</Text>
        <Text style={styles.terms}>Juego limpio: cancelar con 4 horas o menos o no asistir genera un aviso. Con 3 avisos, las ventajas Plus quedan suspendidas hasta el mes siguiente y las reservas se hacen con EasyPass normales.</Text>
      </ScrollView>
      {pack ? (
        <PackOpening
          item={pack.item} player={pack.player} equippedKey={pack.equipped}
          onOpened={(key) => markPackOpened(pack.userId, key)}
          onNext={() => { setPack(null); setShowcaseKey((n) => n + 1); }} onLater={() => setPack(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', padding: layout.screenPadding, paddingBottom: spacing(8), gap: 14 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  backButton: { minHeight: layout.minTouchTarget, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6 },
  backText: { color: colors.white, ...typography.bodyStrong },
  title: { color: colors.white, ...typography.display },
  subtitle: { color: PLUS.muted, fontSize: 16, lineHeight: 23, marginTop: -6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  pillText: { color: PLUS.accent, fontSize: 15, fontWeight: '800' },
  warning: { color: '#fff', fontSize: 14, lineHeight: 20, borderRadius: radii.medium, backgroundColor: 'rgba(255,90,90,0.14)', padding: 14 },
  card: { borderRadius: 20, backgroundColor: 'rgba(28,15,46,0.82)', padding: 18 },
  cardTitle: { color: '#fff', fontSize: 17, fontWeight: '900' },
  cardText: { color: PLUS.muted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  report: { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: PLUS.line },
  reportInner: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, minHeight: 84 },
  facts: { flexDirection: 'row', gap: 16 },
  factValue: { color: PLUS.bright, fontSize: 30, fontWeight: '900' },
  rulesToggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  rule: { color: PLUS.muted, fontSize: 13, lineHeight: 19, marginBottom: 8 },
  linkText: { color: PLUS.accent, fontSize: 15, fontWeight: '900' },
  sectionTitle: { color: '#fff', fontSize: 22, fontWeight: '900', marginTop: 14 },
  stateText: { color: '#fff', fontSize: 15, lineHeight: 22, fontWeight: '700' },
  smallButton: { minHeight: 44, justifyContent: 'center' },
  manageButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: PLUS.line, borderRadius: 14, marginTop: 16 },
  cancelButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  cancelText: { color: PLUS.muted, fontSize: 15, textDecorationLine: 'underline' },
  buy: { borderRadius: 20, borderWidth: 1, borderColor: PLUS.line, padding: 18 },
  price: { color: '#fff', fontSize: 34, fontWeight: '900' },
  period: { color: PLUS.muted, fontSize: 16, fontWeight: '700' },
  promo: { color: colors.orange, fontSize: 15, fontWeight: '900', marginTop: 4, marginBottom: 4 },
  cityLabel: { color: '#fff', fontSize: 16, fontWeight: '900', marginTop: 18 },
  cityRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  cityButton: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: PLUS.line },
  cityButtonActive: { backgroundColor: PLUS.accent, borderColor: PLUS.accent },
  cityButtonText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  subscribe: { minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: PLUS.accent, marginTop: 16 },
  subscribeText: { color: PLUS.ink, fontSize: 17, fontWeight: '900' },
  locker: { minHeight: 96, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 14 },
  lockerText: { maxWidth: '62%' },
  benefit: { flexDirection: 'row', gap: 14, paddingVertical: 14 },
  benefitLine: { borderTopWidth: 1, borderTopColor: 'rgba(205,191,232,0.12)' },
  benefitTitle: { color: '#fff', fontSize: 16, fontWeight: '900' },
  terms: { color: colors.textSubtle, fontSize: 12, lineHeight: 17, marginTop: 4 },
});
