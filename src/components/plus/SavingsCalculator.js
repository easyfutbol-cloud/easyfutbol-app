// "¿Te compensa Plus?": lo que cuesta jugar un mes con y sin Plus, para quien aún no es socio.
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';
import { storedUser } from '../../utils/cardPacks';
import { DEFAULT_MATCHES, MAX_MONTHLY_MATCHES, averageMonthlyMatches, breakEvenMatches, cheapestPack, listPacks, monthlySavings, planTerms } from '../../utils/plusSavings';
import { PLUS } from './plusTheme';

const euros = (cents) => `${(Math.abs(cents) / 100).toFixed(2).replace('.', ',')} €`;
const matchesText = (n) => `${n} ${n === 1 ? 'partido' : 'partidos'}`;
const packText = (credits) => (credits === 1 ? 'EasyPass sueltos' : `pack de ${credits}`);

function Row({ label, detail, value, strong }) {
  return (
    <View style={styles.line} accessible accessibilityLabel={`${label}${detail ? `, ${detail}` : ''}: ${value}`}>
      <View style={styles.flex}>
        <Text style={[styles.label, strong && styles.strong]}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <Text style={[styles.value, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

export default function SavingsCalculator({ plan, location }) {
  const [loaded, setLoaded] = useState(null); // { location, rows }
  const [average, setAverage] = useState(null);
  const [chosenMatches, setMatches] = useState(null);
  const [chosenCredits, setCredits] = useState(null);
  const locationId = Number(location?.id) || null;

  useEffect(() => {
    let active = true;
    if (!locationId) return undefined;
    api.get('/easypass/packs', { params: { location_id: locationId } })
      .then((res) => { if (active) setLoaded({ location, rows: res.data?.data }); })
      .catch(() => { if (active) setLoaded(null); }); // sin precios de esa sede no hay calculadora
    return () => { active = false; };
  }, [locationId]);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/me/inscriptions'), storedUser()])
      .then(([res, user]) => { if (active) setAverage(averageMonthlyMatches(res.data?.data, user?.id)); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const terms = useMemo(() => planTerms(plan), [plan]);
  const packs = useMemo(() => listPacks(loaded?.rows), [loaded]);
  const cheapest = cheapestPack(packs);
  if (!terms || !cheapest) return null;

  const matches = chosenMatches ?? average ?? DEFAULT_MATCHES;
  const pack = packs.find((item) => item.credits === chosenCredits) || cheapest;
  const result = monthlySavings({ matches, pack, terms });
  const breakEven = breakEvenMatches({ pack, terms });
  const covers = result.netCents >= 0;
  const firstPackOffer = (loaded.rows || []).some((row) => row.first_pack_discount_applied);
  const change = (step) => setMatches(Math.min(MAX_MONTHLY_MATCHES, Math.max(1, matches + step)));

  const verdict = result.netCents === 0 ? 'Te cuesta lo mismo con Plus que sin Plus'
    : covers ? `Con Plus pagas ${euros(result.netCents)} menos al mes`
    : `Por solo ${euros(result.netCents)} al mes disfrutas de todas las ventajas Plus`;
  const threshold = breakEven ? `Con ${pack.credits === 1 ? 'EasyPass sueltos' : 'este pack'}, el ahorro cubre la cuota a partir de ${matchesText(breakEven)} al mes.` : 'Con este pack, el ahorro no llega a cubrir la cuota ni jugando a diario.';

  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">¿Te compensa Plus?</Text>

      <Text style={styles.question}>¿Cuántos partidos juegas al mes?</Text>
      <View style={styles.stepper}>
        <TouchableOpacity style={[styles.step, matches <= 1 && styles.off]} onPress={() => change(-1)} disabled={matches <= 1} accessibilityRole="button" accessibilityLabel="Un partido menos">
          <Ionicons name="remove" size={24} color={PLUS.accent} />
        </TouchableOpacity>
        <Text style={styles.count} accessibilityLiveRegion="polite" accessibilityLabel={`${matchesText(matches)} al mes`}>{matches}</Text>
        <TouchableOpacity style={[styles.step, matches >= MAX_MONTHLY_MATCHES && styles.off]} onPress={() => change(1)} disabled={matches >= MAX_MONTHLY_MATCHES} accessibilityRole="button" accessibilityLabel="Un partido más">
          <Ionicons name="add" size={24} color={PLUS.accent} />
        </TouchableOpacity>
      </View>
      {average ? <Text style={styles.hint}>Tu media de los últimos meses: {matchesText(average)} al mes.</Text> : null}

      <Text style={styles.question}>¿Qué pack de EasyPass compras?</Text>
      <View style={styles.packs}>
        {packs.map((item) => {
          const selected = item.credits === pack.credits;
          return (
            <TouchableOpacity key={item.credits} style={[styles.pack, selected && styles.packOn]} onPress={() => setCredits(item.credits)} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${item.credits} EasyPass por ${euros(item.priceCents)}`}>
              <Text style={[styles.packCredits, selected && styles.packInk]}>{item.credits}</Text>
              <Text style={[styles.packPrice, selected && styles.packInk]} numberOfLines={1} adjustsFontSizeToFit>{euros(item.priceCents)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.table}>
        <Row label="Sin Plus" detail={`${matchesText(matches)} a ${euros(result.unitCents)}`} value={euros(result.normalCents)} />
        <Row
          label="EasyPass con Plus"
          detail={[result.included ? `${result.included} ${result.included === 1 ? 'incluido' : 'incluidos'}` : null, result.paid ? `${result.paid} a ${euros(result.plusUnitCents)} (−${terms.discountPercent} %)` : null].filter(Boolean).join(' + ')}
          value={euros(result.plusCents)}
        />
        <Row label="Ahorro en EasyPass" value={euros(result.savedCents)} />
        <Row label="Cuota de Plus" value={`−${euros(result.feeCents)}`} />
        <Row strong label="Diferencia al mes" value={`${result.netCents > 0 ? '+' : result.netCents < 0 ? '−' : ''}${euros(result.netCents)}`} />
      </View>

      <View style={styles.verdict} accessibilityLiveRegion="polite">
        <Text style={styles.verdictTitle}>{verdict}</Text>
        <Text style={styles.verdictText}>{covers ? threshold : `Es lo que te cuesta Plus de verdad: la cuota menos lo que ahorras en EasyPass. ${threshold}`}</Text>
        {pack !== cheapest ? <Text style={styles.verdictText}>También puedes ahorrar sin Plus: con el {packText(cheapest.credits)}, cada partido sale a {euros(cheapest.priceCents / cheapest.credits)}.</Text> : null}
      </View>

      <Text style={styles.extras}>Esta cuenta solo mira el dinero. Con Plus también tienes informe del jugador, carta y portada, sorteo mensual, prioridad en listas de espera, cambio de equipo y más margen para cancelar.</Text>
      <Text style={styles.basis}>
        Precios de {loaded.location.name}. Los EasyPass no caducan, así que repartimos el precio del pack entre sus partidos aunque te dure más de un mes. No contamos promociones puntuales.
        {firstPackOffer ? ' Tampoco tu descuento en el primer EasyPass suelto: es de una sola vez, lo tienes con o sin Plus y no se suma al de Plus.' : ''}
      </Text>
    </View>
  );
}

// En iOS un párrafo cuya altura justa es un número entero puede perder la última línea al
// redondear a píxeles. Con una pizca menos, la altura se redondea hacia arriba y cabe siempre.
const line = (height) => height - 0.07;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 20, backgroundColor: 'rgba(28,15,46,0.82)', padding: 18 },
  title: { color: '#fff', fontSize: 20, fontWeight: '900' },
  question: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  step: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: PLUS.line, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  count: { color: PLUS.bright, fontSize: 44, fontWeight: '900', fontVariant: ['tabular-nums'] },
  hint: { color: PLUS.muted, fontSize: 13, lineHeight: line(18), marginTop: 6, textAlign: 'center' },
  packs: { flexDirection: 'row', gap: 6, marginTop: 10 },
  pack: { flex: 1, minHeight: 58, borderRadius: 12, borderWidth: 1, borderColor: PLUS.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  packOn: { backgroundColor: PLUS.accent, borderColor: PLUS.accent },
  packCredits: { color: '#fff', fontSize: 18, fontWeight: '900' },
  packPrice: { color: PLUS.muted, fontSize: 12, fontWeight: '700' },
  packInk: { color: PLUS.ink },
  table: { marginTop: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: 'rgba(205,191,232,0.12)' },
  label: { color: '#fff', fontSize: 15, fontWeight: '600' },
  detail: { color: PLUS.muted, fontSize: 13, lineHeight: line(18) },
  value: { color: '#fff', fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  strong: { fontSize: 17, fontWeight: '900' },
  verdict: { borderRadius: 14, backgroundColor: PLUS.wash, padding: 14, marginTop: 14 },
  verdictTitle: { color: PLUS.bright, fontSize: 18, lineHeight: line(24), fontWeight: '900' },
  verdictText: { color: '#fff', fontSize: 14, lineHeight: line(20), marginTop: 6 },
  extras: { color: '#fff', fontSize: 14, lineHeight: line(20), marginTop: 14 },
  basis: { color: PLUS.muted, fontSize: 12, lineHeight: line(17), marginTop: 10 },
});
