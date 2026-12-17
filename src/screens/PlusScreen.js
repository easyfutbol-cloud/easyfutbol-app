import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api/client';
import { colors, layout, radii, shadows, spacing, typography } from '../theme';
import { goBackOrFallback } from '../utils/navigation';
import PlusShowcase from '../components/profile/PlusShowcase';

const BENEFITS = [
  { icon: 'sparkles-outline', title: 'Carta y portada exclusivas', text: 'Una carta especial animada y su portada "Miembro desde", tuyas mientras seas Plus.' },
  { icon: 'gift-outline', title: 'Sorteo de 5 EasyPass cada mes', text: 'Cada día 25 a las 16:00 la app sortea 5 EasyPass para un ganador entre los Plus. Entras automáticamente, sin hacer nada.' },
  { icon: 'ticket-outline', title: '1 EasyPass cada mes', text: 'Recíbelo automáticamente con cada renovación.' },
  { icon: 'pricetag-outline', title: '10% de descuento', text: 'Aplicado automáticamente al comprar packs de EasyPass.' },
  { icon: 'flash-outline', title: 'Prioridad en listas de espera', text: 'Tu solicitud Plus tendrá prioridad cuando se libere una plaza.' },
  { icon: 'trophy-outline', title: 'Torneos antes que nadie', text: 'Acceso anticipado a las inscripciones de próximos torneos.' },
  { icon: 'time-outline', title: 'Cancelación más flexible', text: 'Recupera tu EasyPass cancelando con más de 4 horas de antelación.' },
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

  const loadStatus = useCallback(async () => {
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
    } catch (error) {
      Alert.alert('EasyFutbol Plus', error?.response?.data?.msg || 'No se pudo consultar tu suscripción.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadStatus(); }, [loadStatus]));

  const openStripeFlow = async (path, urlKey, body) => {
    try {
      setProcessing(true);
      const { data } = await api.post(path, body);
      const url = data?.[urlKey];
      if (!url) throw new Error('Stripe no devolvió un enlace válido');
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
  const displayedPlans = plans.length
    ? plans.filter((plan) => plan.code === 'plus')
    : [{ code:'plus', name:'EasyFutbol Plus', price_cents:999, checkout_available:true, benefits:{ monthly_easypass:1, easypass_discount_percent:10 } }];

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={['#3D2D07', '#15130D', '#0A0C10']} style={styles.hero}>
          <TouchableOpacity style={styles.backButton} onPress={() => goBackOrFallback(navigation, 'Profile')} accessibilityRole="button">
            <Ionicons name="arrow-back" size={20} color={colors.white} />
            <Text style={styles.backText}>Volver</Text>
          </TouchableOpacity>
          <View style={styles.plusMark}><Ionicons name="star" size={28} color="#161109" /></View>
          <Text style={styles.eyebrow}>LA EXPERIENCIA PREMIUM</Text>
          <Text style={styles.title}>EasyFutbol <Text style={styles.goldText}>Plus</Text></Text>
          <Text style={styles.price}>9,99 €<Text style={styles.period}> / mes</Text></Text>
          <Text style={styles.subtitle}>Más ventajas para jugar más, ahorrar y vivir EasyFutbol antes que nadie.</Text>

          {!loading ? <PlusShowcase isMember={Boolean(currentPlan || status?.is_plus)} /> : null}

          {loading ? (
            <ActivityIndicator color="#F4C95D" style={styles.loader} />
          ) : currentPlan || status?.is_plus ? (
            <View style={styles.activeCard}>
              <View style={styles.activePill}><View style={[styles.activeDot, status?.plus_benefits_suspended && styles.suspendedDot]} /><Text style={styles.activePillText}>{status?.plus_benefits_suspended ? 'VENTAJAS SUSPENDIDAS' : isGift ? 'PLUS DE REGALO' : `${String(currentPlan || 'plus').toUpperCase()} ACTIVO`}</Text></View>
              <Text style={styles.activeText}>
                {status?.plus_benefits_suspended
                  ? 'Has alcanzado 3 avisos este mes. Hasta el próximo mes podrás jugar comprando EasyPass normales, sin ventajas Plus.'
                  : isPermanentGift
                  ? 'Tienes EasyFutbol Plus permanente. No caduca, no se renueva y no se te cobrará nada.'
                  : isGift
                  ? `Te hemos regalado un mes de EasyFutbol Plus. Empieza el ${giftStartDate || 'día del regalo'} y termina el ${renewalDate || 'mismo día del mes siguiente'} a las 23:59. No se renueva ni se te cobrará nada.`
                  : currentSubscription?.cancel_at_period_end || status?.cancel_at_period_end
                  ? `Tus ventajas estarán activas hasta ${renewalDate || 'el final del periodo'}.`
                  : `Próxima renovación: ${renewalDate || 'según tu periodo de Stripe'}.`}
              </Text>
              {!isGift && currentSubscription ? (
                <View style={styles.locationRow}>
                  <Text style={[styles.warningCounter, styles.locationText]}>
                    {subscriptionLocationName ? `Sede: ${subscriptionLocationName} · tu EasyPass mensual se suma a esta ciudad` : 'Sin sede: tu EasyPass mensual vale en cualquier ciudad'}
                  </Text>
                  <TouchableOpacity style={styles.changeLocationButton} onPress={changeLocation} disabled={processing || !locations.length} accessibilityRole="button">
                    <Ionicons name="location" size={14} color="#F4C95D" />
                    <Text style={styles.changeLocationText}>{subscriptionLocationName ? 'Cambiar sede' : 'Elegir sede'}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
              <Text style={styles.warningCounter}>Avisos este mes: {Number(status?.fair_play_warnings || 0)}/3</Text>
              {!isGift ? (
                <TouchableOpacity style={styles.manageButton} onPress={() => openStripeFlow(currentPlan ? '/subscriptions/portal' : '/plus/portal', 'portal_url')} disabled={processing}>
                  <Text style={styles.manageButtonText}>{processing ? 'Abriendo Stripe…' : 'Gestionar suscripción'}</Text>
                </TouchableOpacity>
              ) : null}
              {!isGift ? (
                isCancelled ? (
                  <TouchableOpacity style={styles.cancelButton} onPress={() => updateRenewal(false)} disabled={processing} accessibilityRole="button">
                    <Text style={styles.reactivateText}>Reactivar renovación</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={styles.cancelButton} onPress={confirmCancel} disabled={processing} accessibilityRole="button">
                    <Text style={styles.cancelText}>Cancelar suscripción</Text>
                  </TouchableOpacity>
                )
              ) : null}
            </View>
          ) : (
            <View>
              <Text style={styles.cityLabel}>¿EN QUÉ SEDE JUEGAS?</Text>
              <View style={styles.cityRow}>
                {locations.map((location) => {
                  const isSelected = Number(location.id) === Number(selectedLocationId);
                  return (
                    <TouchableOpacity
                      key={location.id}
                      style={[styles.cityButton, isSelected && styles.cityButtonActive]}
                      onPress={() => setSelectedLocationId(Number(location.id))}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Ionicons name="location" size={16} color={isSelected ? '#161109' : '#F4C95D'} />
                      <Text style={[styles.cityButtonText, isSelected && styles.cityButtonTextActive]}>{location.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.cityHint}>
                {selectedLocationName
                  ? `Tu EasyPass mensual se añadirá a tu saldo de ${selectedLocationName}.`
                  : 'Elige tu sede: tu EasyPass mensual solo servirá en esa ciudad.'}
              </Text>
              <TouchableOpacity
                style={[styles.subscribeButton, !selectedLocationId && styles.subscribeButtonDisabled]}
                onPress={() => openStripeFlow('/subscriptions/plus/checkout', 'checkout_url', { location_id: selectedLocationId })}
                disabled={processing || !selectedLocationId}
                accessibilityRole="button"
                accessibilityState={{ disabled: processing || !selectedLocationId }}
              >
                <Text style={styles.subscribeButtonText}>{processing ? 'Abriendo Stripe…' : selectedLocationName ? `Hazte Plus en ${selectedLocationName}` : 'Elige tu sede'}</Text>
                {!processing && selectedLocationId ? <Ionicons name="arrow-forward" size={20} color="#161109" /> : null}
              </TouchableOpacity>
            </View>
          )}
        </LinearGradient>

        <View style={styles.billingNotice} accessibilityRole="summary">
          <View style={styles.billingNoticeIcon}>
            <Ionicons name="calendar" size={24} color="#F4C95D" />
          </View>
          <View style={styles.billingNoticeCopy}>
            <Text style={styles.billingNoticeEyebrow}>IMPORTANTE · FACTURACIÓN</Text>
            <Text style={styles.billingNoticeTitle}>Un mes desde tu alta</Text>
            <Text style={styles.billingNoticeText}>
              Al suscribirte se cobra el primer mes. Cada renovación llega un mes después: si te apuntas el día 15, el siguiente cobro es el 15 del mes siguiente.
            </Text>
            <View style={styles.billingRenewalRow}>
              <Ionicons name="repeat" size={17} color={colors.orange} />
              <Text style={styles.billingRenewalText}>Te cobramos cada mes el mismo día en que te diste de alta.</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionEyebrow}>TU PLAN</Text>
        <Text style={styles.sectionTitle}>EasyFutbol Plus</Text>
        <View style={styles.planGrid}>
          {displayedPlans.map((plan) => {
            const isCurrent = currentPlan === plan.code || (!currentPlan && plan.code === 'plus' && status?.is_plus);
            return (
              <LinearGradient key={plan.code} colors={['#352B0C','#12110D']} style={styles.planCard}>
                <View style={styles.planTopRow}>
                  <Text style={styles.planMedal}>⭐️</Text>
                  {isCurrent ? <View style={styles.currentPill}><Text style={styles.currentPillText}>TU PLAN</Text></View> : null}
                </View>
                <Text style={styles.planName}>{plan.name}</Text>
                {!isCurrent && plan.site_promo?.active && Number(plan.first_payment_cents) < Number(plan.price_cents) ? (
                  <Text style={styles.promoNote}>
                    {String(plan.site_promo.label || 'Oferta').toUpperCase()} · −{plan.site_promo.percent}% · primer mes a {(Number(plan.first_payment_cents) / 100).toFixed(2).replace('.', ',')} €
                  </Text>
                ) : null}
                <Text style={styles.planPrice}>{(Number(plan.price_cents || 0) / 100).toFixed(2).replace('.', ',')} €<Text style={styles.planPeriod}> / mes</Text></Text>
                <Text style={styles.planBenefit}>✓ {Number(plan.benefits?.monthly_easypass || 0)} EasyPass al mes</Text>
                <Text style={styles.planBenefit}>✓ {Number(plan.benefits?.easypass_discount_percent || 0)}% de descuento</Text>
                <Text style={styles.planBenefit}>✓ Sorteo de 5 EasyPass cada mes</Text>
                <Text style={styles.planBenefit}>✓ Cancelación hasta 4 horas antes</Text>
                {!isCurrent ? (
                  <View style={styles.planBillingNote}>
                    <Ionicons name="information-circle" size={17} color="#F4C95D" />
                    <Text style={styles.planBillingNoteText}>Cobro al contratar · renueva cada mes desde tu alta</Text>
                  </View>
                ) : null}
                {!isCurrent ? (
                  <TouchableOpacity
                    style={[styles.planButton, !plan.checkout_available && styles.planButtonDisabled]}
                    disabled={processing || !plan.checkout_available}
                    onPress={() => openStripeFlow(`/subscriptions/${plan.code}/checkout`, 'checkout_url')}
                  >
                    <Text style={styles.planButtonText}>{plan.checkout_available ? 'Elegir Plus' : 'Próximamente'}</Text>
                  </TouchableOpacity>
                ) : null}
              </LinearGradient>
            );
          })}
        </View>

        <View style={styles.raffleCard}>
          <View style={styles.raffleIcon}><Ionicons name="gift" size={26} color="#1d2129" /></View>
          <View style={styles.benefitCopy}>
            <Text style={styles.raffleEyebrow}>SORTEO MENSUAL</Text>
            <Text style={styles.raffleTitle}>5 EasyPass cada mes</Text>
            <Text style={styles.raffleText}>{currentPlan || status?.is_plus ? 'Ya participas: entras en cada sorteo mientras seas Plus.' : 'Hazte Plus y entra automáticamente en el sorteo de cada mes.'}</Text>
            <Text style={styles.raffleNext}>Próximo sorteo: {nextRaffleLabel()}</Text>
          </View>
        </View>
        <View style={styles.raffleRules}>
          <Text style={styles.raffleRulesTitle}>Bases del sorteo</Text>
          {RAFFLE_RULES.map((rule) => (
            <View key={rule} style={styles.raffleRule}>
              <Text style={styles.raffleBullet}>•</Text>
              <Text style={styles.raffleRuleText}>{rule}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionEyebrow}>VENTAJAS PLUS</Text>
        <Text style={styles.sectionTitle}>Juega con ventaja</Text>
        <View style={styles.benefitsList}>
          {BENEFITS.map((benefit) => (
            <View key={benefit.title} style={styles.benefitCard}>
              <View style={styles.benefitIcon}><Ionicons name={benefit.icon} size={23} color="#F4C95D" /></View>
              <View style={styles.benefitCopy}>
                <Text style={styles.benefitTitle}>{benefit.title}</Text>
                <Text style={styles.benefitText}>{benefit.text}</Text>
              </View>
              <Ionicons name="checkmark-circle" size={22} color={colors.success} />
            </View>
          ))}
        </View>

        <Text style={styles.terms}>Suscripción mensual con renovación automática. Puedes cancelarla en cualquier momento desde esta pantalla; las ventajas permanecen activas hasta el final del periodo pagado.</Text>
        <Text style={styles.terms}>El acceso comienza al contratar y el primer cobro se realiza en ese momento. Cada renovación se cobra un mes después de la anterior, el mismo día del mes en que te diste de alta.</Text>
        <Text style={styles.terms}>Sorteo mensual: cada día 25 a las 16:00 (hora española) la app sortea de forma aleatoria 5 EasyPass para un único ganador entre quienes son Plus sin interrupción desde al menos 5 días antes (el día 20 a las 16:00) hasta el momento del sorteo. El ganador recibe una notificación a las 16:00 del día 25.</Text>
        <Text style={styles.terms}>Política de juego limpio: cancelar con 4 horas o menos o no asistir genera un aviso. Con 3 avisos, las ventajas Plus quedan suspendidas hasta el mes siguiente y las reservas deberán realizarse con EasyPass normales.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', padding: layout.screenPadding, paddingBottom: spacing(6) },
  hero: { borderRadius: radii.large, borderWidth: 1, borderColor: 'rgba(244,201,93,0.34)', padding: spacing(2), marginBottom: spacing(3), overflow: 'hidden', ...shadows.card },
  backButton: { minHeight: layout.minTouchTarget, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing(0.75) },
  backText: { color: colors.white, ...typography.bodyStrong },
  plusMark: { width: 56, height: 56, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F4C95D', marginTop: spacing(1) },
  eyebrow: { color: '#F4C95D', ...typography.overline, marginTop: spacing(1.5) },
  title: { color: colors.white, ...typography.display, marginTop: spacing(0.5) },
  goldText: { color: '#F4C95D' },
  price: { color: '#F4C95D', fontSize: 29, lineHeight: 35, fontWeight: '900', marginTop: spacing(1) },
  period: { color: '#D7C995', fontSize: 15, fontWeight: '700' },
  subtitle: { color: colors.textMuted, ...typography.body, maxWidth: 560, marginTop: spacing(0.75) },
  loader: { marginVertical: spacing(2) },
  subscribeButton: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing(0.75), backgroundColor: '#F4C95D', borderRadius: radii.medium, paddingHorizontal: spacing(2), marginTop: spacing(2) },
  subscribeButtonDisabled: { opacity: 0.45 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: spacing(1), marginTop: spacing(0.5) },
  locationText: { flex: 1, marginTop: 0 },
  changeLocationButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, borderRadius: radii.medium, borderWidth: 1, borderColor: 'rgba(244,201,93,0.38)' },
  changeLocationText: { color: '#F4C95D', fontSize: 12, fontWeight: '900' },
  cityLabel: { color: '#F4C95D', ...typography.overline, marginTop: spacing(2) },
  cityRow: { flexDirection: 'row', gap: spacing(1), marginTop: spacing(1) },
  cityButton: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radii.medium, borderWidth: 1, borderColor: 'rgba(244,201,93,0.38)', backgroundColor: 'rgba(0,0,0,0.25)' },
  cityButtonActive: { backgroundColor: '#F4C95D', borderColor: '#F4C95D' },
  cityButtonText: { color: colors.white, fontWeight: '900', fontSize: 15 },
  cityButtonTextActive: { color: '#161109' },
  cityHint: { color: colors.textMuted, ...typography.caption, marginTop: spacing(1) },
  subscribeButtonText: { color: '#161109', ...typography.bodyStrong, fontWeight: '900' },
  activeCard: { backgroundColor: 'rgba(244,201,93,0.10)', borderWidth: 1, borderColor: 'rgba(244,201,93,0.26)', borderRadius: radii.medium, padding: spacing(1.5), marginTop: spacing(2) },
  activePill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing(0.6) },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  suspendedDot: { backgroundColor:colors.danger },
  activePillText: { color: '#F4C95D', ...typography.overline },
  activeText: { color: colors.white, ...typography.body, marginTop: spacing(0.75) },
  warningCounter: { color:'#F4C95D', ...typography.caption, marginTop:spacing(0.75), fontWeight:'900' },
  manageButton: { minHeight: layout.minTouchTarget, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(244,201,93,0.38)', borderRadius: radii.medium, marginTop: spacing(1.25) },
  manageButtonText: { color: '#F4C95D', ...typography.bodyStrong },
  cancelButton: { minHeight: layout.minTouchTarget, alignItems: 'center', justifyContent: 'center', marginTop: spacing(0.5) },
  cancelText: { color: 'rgba(255,255,255,0.55)', ...typography.body, textDecorationLine: 'underline' },
  reactivateText: { color: '#F4C95D', ...typography.bodyStrong, textDecorationLine: 'underline' },
  billingNotice: { flexDirection:'row',alignItems:'flex-start',gap:spacing(1.25),backgroundColor:'rgba(244,201,93,0.09)',borderWidth:1.5,borderColor:'rgba(244,201,93,0.50)',borderRadius:radii.large,padding:spacing(1.75),marginBottom:spacing(3) },
  billingNoticeIcon: { width:46,height:46,borderRadius:15,backgroundColor:'rgba(244,201,93,0.13)',alignItems:'center',justifyContent:'center' },
  billingNoticeCopy: { flex:1 },
  billingNoticeEyebrow: { color:'#F4C95D',...typography.overline,fontSize:9 },
  billingNoticeTitle: { color:colors.white,...typography.heading,marginTop:3 },
  billingNoticeText: { color:colors.textMuted,...typography.body,marginTop:spacing(0.75) },
  billingRenewalRow: { flexDirection:'row',alignItems:'flex-start',gap:7,backgroundColor:'rgba(0,0,0,0.20)',borderRadius:radii.medium,padding:spacing(1),marginTop:spacing(1) },
  billingRenewalText: { flex:1,color:colors.white,...typography.caption },
  sectionEyebrow: { color: '#F4C95D', ...typography.overline },
  sectionTitle: { color: colors.white, ...typography.heading, marginTop: 3, marginBottom: spacing(1.5) },
  raffleCard: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(217,223,232,0.45)', backgroundColor: 'rgba(217,223,232,0.08)', padding: 16, marginBottom: 10 },
  raffleNext: { color: '#D9DFE8', fontSize: 13, fontWeight: '800', marginTop: 6 },
  raffleRules: { borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.03)', padding: 14, marginBottom: 22 },
  raffleRulesTitle: { color: '#fff', fontSize: 14, fontWeight: '900', marginBottom: 8 },
  raffleRule: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  raffleBullet: { color: '#c7cfdb', fontSize: 13, lineHeight: 18 },
  raffleRuleText: { flex: 1, color: '#b8b8be', fontSize: 13, lineHeight: 18 },
  raffleIcon: { width: 50, height: 50, borderRadius: 14, backgroundColor: '#D9DFE8', alignItems: 'center', justifyContent: 'center' },
  raffleEyebrow: { color: '#c7cfdb', fontSize: 11, fontWeight: '900', letterSpacing: 1.2 },
  raffleTitle: { color: '#fff', fontSize: 18, fontWeight: '900', marginTop: 2 },
  raffleText: { color: '#c9c9ce', fontSize: 13, lineHeight: 18, marginTop: 3 },
  benefitsList: { gap: spacing(1) },
  planGrid: { gap:spacing(1.25), marginBottom:spacing(3) },
  planCard: { borderRadius:radii.large, borderWidth:1, borderColor:'rgba(244,201,93,0.30)', padding:spacing(2) },
  proPlanCard: { borderColor:'rgba(255,188,45,0.65)' },
  planTopRow: { flexDirection:'row', alignItems:'center', justifyContent:'space-between' },
  planMedal: { fontSize:30 },
  currentPill: { backgroundColor:'#F4C95D', borderRadius:radii.pill, paddingHorizontal:10, paddingVertical:5 },
  currentPillText: { color:'#161109', fontSize:9, fontWeight:'900', letterSpacing:0.8 },
  planName: { color:colors.white, ...typography.heading, marginTop:spacing(1) },
  planPrice: { color:'#F4C95D', fontSize:26, fontWeight:'900', marginVertical:spacing(1) },
  promoNote: { color:colors.orange, fontSize:11, fontWeight:'900', letterSpacing:0.6, marginTop:spacing(1) },
  planPeriod: { color:'#D7C995', fontSize:13, fontWeight:'700' },
  planBenefit: { color:colors.textMuted, ...typography.caption, marginTop:5 },
  planBillingNote: { flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'rgba(244,201,93,0.08)',borderRadius:radii.small,padding:spacing(1),marginTop:spacing(1.25) },
  planBillingNoteText: { flex:1,color:'#E7D9A6',fontSize:11,lineHeight:15,fontWeight:'800' },
  planButton: { minHeight:48, borderRadius:radii.medium, backgroundColor:'#F4C95D', alignItems:'center', justifyContent:'center', marginTop:spacing(1.5) },
  proPlanButton: { backgroundColor:'#FFB91F' },
  planButtonDisabled: { backgroundColor:colors.surfaceElevated, opacity:0.75 },
  planButtonText: { color:'#161109', ...typography.bodyStrong, fontWeight:'900' },
  benefitCard: { minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: spacing(1.25), backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, padding: spacing(1.5) },
  benefitIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(244,201,93,0.10)' },
  benefitCopy: { flex: 1 },
  benefitTitle: { color: colors.white, ...typography.bodyStrong },
  benefitText: { color: colors.textMuted, ...typography.caption, marginTop: 3 },
  terms: { color: colors.textSubtle, ...typography.caption, textAlign: 'center', marginTop: spacing(2.5) },
});
