// Explica cómo se calcula la media de la carta de jugador. Los números deben
// coincidir con easyfutbol-backend/src/services/playerCardService.js: si cambias
// allí un peso o un tope, cámbialo también aquí.
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ScreenHeader';
import { CARD_TIERS } from '../utils/profileTheme';

const ORANGE = '#ff5a00';

// Qué mide cada atributo y con cuánto se llega a 99.
const ATTRIBUTES = [
  { label: 'GOL', name: 'Gol', icon: 'football-outline', text: 'Goles por partido. Con 1,5 goles por partido llegas a 99.' },
  { label: 'ASI', name: 'Asistencias', icon: 'git-branch-outline', text: 'Asistencias por partido. Con 1,2 por partido llegas a 99.' },
  { label: 'PAR', name: 'Paradas', icon: 'hand-left-outline', text: 'Paradas por partido. Con 5 paradas por partido llegas a 99.' },
  { label: 'VIC', name: 'Victorias', icon: 'trophy-outline', text: 'El porcentaje de partidos que ganas. Si los ganas todos, 99.' },
  { label: 'MVP', name: 'MVP', icon: 'star-outline', text: 'Las veces que eres MVP. Si lo eres en 2 de cada 5 partidos, 99.' },
  { label: 'EXP', name: 'Experiencia', icon: 'time-outline', text: 'Los partidos que has jugado. Con 40 partidos llegas a 99.' },
  { label: 'DEF', name: 'Defensa', icon: 'shield-outline', text: 'Solo para defensas. Los goles que encaja tu equipo por partido: cuantos menos, más alto. Lo explicamos abajo.' },
];

// Cuánto cuenta cada atributo en la media, según la posición del perfil.
const POSITIONS = [
  { key: 'forward', title: 'Delantero', weights: [['Gol', 40], ['Victorias', 20], ['Asistencias', 15], ['MVP', 15], ['Experiencia', 10]] },
  { key: 'midfielder', title: 'Centrocampista', weights: [['Asistencias', 35], ['Victorias', 25], ['Gol', 15], ['MVP', 15], ['Experiencia', 10]] },
  { key: 'defender', title: 'Defensa', note: 'Con 3 partidos o más con el marcador completo.', weights: [['Defensa', 50], ['Victorias', 20], ['Experiencia', 15], ['MVP', 8], ['Asistencias', 7]] },
  { key: 'defender', title: 'Defensa (aún sin marcadores)', note: 'Mientras no tenga 3 partidos con el marcador completo.', weights: [['Victorias', 45], ['MVP', 20], ['Asistencias', 15], ['Experiencia', 15], ['Gol', 5]] },
  { key: 'goalkeeper', title: 'Portero', weights: [['Paradas', 50], ['Victorias', 25], ['Experiencia', 15], ['MVP', 10]] },
  { key: null, title: 'Sin posición elegida', weights: [['Gol', 25], ['Victorias', 25], ['Asistencias', 20], ['MVP', 15], ['Experiencia', 15]] },
];

// Ejemplos de la nota DEF (salen de la fórmula con muchos partidos jugados).
const DEFENSE_EXAMPLES = [['2 goles', '99'], ['3 goles', '95'], ['4 goles', '91'], ['5,5 goles (lo normal)', '84'], ['7 goles', '77'], ['9 goles', '69']];

const TIERS = [['elite', '84 o más'], ['gold', '72 a 83'], ['silver', '60 a 71'], ['bronze', 'menos de 60']];

export default function CardRatingInfoScreen({ route }) {
  const myPosition = route?.params?.position;
  const positionTag = route?.params?.isOwner === false ? 'SU POSICIÓN' : 'TU POSICIÓN';
  // La posición del jugador va primero y resaltada.
  const positions = myPosition
    ? [...POSITIONS.filter((p) => p.key === myPosition), ...POSITIONS.filter((p) => p.key !== myPosition)]
    : POSITIONS;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <ScreenHeader eyebrow="CARTA DE JUGADOR" title="¿Cómo se calcula la media?" description="La media sale sola de tus partidos en EasyFutbol. Nadie la pone a mano." />

      <Step number="1" title="Necesitas 3 partidos">
        Hasta que juegues 3 partidos, tu carta sale con un guion en lugar de la media. Con pocos partidos, una buena o mala tarde cambiaría demasiado el número.
      </Step>

      <View style={[styles.card, styles.positionCard]}>
        <Text style={styles.rowTitle}>En 2027 empezamos de cero</Text>
        <Text style={styles.rowText}>Desde el 1 de enero, la media cuenta solo los partidos de 2027. No pierdes nada más: tus goles totales, tu álbum, tus hitos y tus clubes siguen igual.</Text>
      </View>

      <Step number="2" title="Cada atributo va de 45 a 99">
        Empiezas en 45 y subes con lo que haces en cada partido. Se mira lo que haces de media por partido, no el total: así no gana quien más juega, sino quien mejor juega. Los primeros pasos suben más rápido que los últimos, para que llegar a 99 cueste de verdad.
      </Step>

      <View style={styles.card}>
        {ATTRIBUTES.map((attribute, index) => (
          <View key={attribute.label} style={[styles.row, index > 0 && styles.divider]}>
            <View style={styles.badge}><Text style={styles.badgeText}>{attribute.label}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{attribute.name}</Text>
              <Text style={styles.rowText}>{attribute.text}</Text>
            </View>
          </View>
        ))}
      </View>

      <Step number="3" title="Cada posición cuenta distinto">
        La media mezcla los atributos según la posición que tengas en tu perfil. A un delantero le cuentan sobre todo los goles; a un portero, las paradas. Estos son los porcentajes:
      </Step>

      {positions.map((position) => {
        const mine = myPosition && position.key === myPosition;
        return (
          <View key={position.title} style={[styles.card, styles.positionCard, mine && styles.mine]}>
            <View style={styles.positionHeader}>
              <Text style={styles.positionTitle}>{position.title}</Text>
              {mine ? <Text style={styles.mineTag}>{positionTag}</Text> : null}
            </View>
            {position.note ? <Text style={styles.positionNote}>{position.note}</Text> : null}
            {position.weights.map(([name, percent]) => (
              <View key={name} style={styles.weightRow}>
                <Text style={styles.weightName}>{name}</Text>
                <View style={styles.barTrack}><View style={[styles.bar, { width: `${percent * 2}%` }]} /></View>
                <Text style={styles.weightValue}>{percent}%</Text>
              </View>
            ))}
          </View>
        );
      })}
      <Text style={styles.small}>La carta enseña 6 atributos, pero solo cuentan los de la lista de tu posición. Por ejemplo, a un delantero no le cuentan las paradas.</Text>

      <Step number="4" title="Los defensas: goles encajados">
        En un partido normal de EasyFutbol, cada equipo encaja entre 5 y 6 goles. Si tu equipo encaja menos cuando juegas, tu nota de Defensa sube. En la carta, Defensa (DEF) ocupa el sitio de Paradas.
      </Step>

      <View style={styles.card}>
        <Text style={[styles.rowText, styles.tableIntro]}>Goles que encaja tu equipo de media → nota DEF</Text>
        {DEFENSE_EXAMPLES.map(([goals, score], index) => (
          <View key={goals} style={[styles.tableRow, index > 0 && styles.divider]}>
            <Text style={styles.tableLabel}>{goals}</Text>
            <Text style={styles.tableValue}>{score}</Text>
          </View>
        ))}
      </View>
      <View style={styles.list}>
        <Bullet>Solo cuentan los partidos con el marcador completo: todos los goles apuntados y un resultado que cuadra. Si falta algún gol, ese partido no cuenta para nadie.</Bullet>
        <Bullet>Hacen falta 3 partidos así. Hasta entonces, el defensa se calcula como antes, sin la nota DEF.</Bullet>
        <Bullet>Con pocos partidos, tu nota se acerca a lo normal: una sola tarde muy buena no te sube a 99 de golpe.</Bullet>
      </View>

      <Step number="5" title="El color de la carta">
        Depende de tu media:
      </Step>
      <View style={styles.card}>
        {TIERS.map(([tier, range], index) => (
          <View key={tier} style={[styles.tableRow, index > 0 && styles.divider]}>
            <View style={styles.tierName}>
              <View style={[styles.tierDot, { backgroundColor: CARD_TIERS[tier].glow }]} />
              <Text style={styles.tableLabel}>{CARD_TIERS[tier].label}</Text>
            </View>
            <Text style={styles.tableValue}>{range}</Text>
          </View>
        ))}
      </View>

      <View style={styles.tip}>
        <Ionicons name="bulb-outline" size={18} color={ORANGE} />
        <Text style={styles.tipText}>¿Tu media no encaja con cómo juegas? Revisa tu posición en tu perfil: es lo que más cambia el cálculo.</Text>
      </View>
    </ScrollView>
  );
}

function Step({ number, title, children }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{number}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepText}>{children}</Text>
      </View>
    </View>
  );
}

function Bullet({ children }) {
  return (
    <View style={styles.bullet}>
      <View style={styles.bulletDot} />
      <Text style={styles.bulletText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 17, paddingBottom: 110 },
  step: { flexDirection: 'row', gap: 12, marginTop: 24, marginBottom: 12 },
  stepNumber: { width: 26, height: 26, borderRadius: 13, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepNumberText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  stepTitle: { color: '#fff', fontSize: 16, fontWeight: '900' },
  stepText: { color: '#9a9aa0', fontSize: 13, lineHeight: 19, marginTop: 4 },
  card: { backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 18, paddingHorizontal: 15, borderWidth: 1, borderColor: '#29292d' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: '#29292d' },
  badge: { width: 44, height: 30, borderRadius: 8, backgroundColor: '#2b211c', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: ORANGE, fontWeight: '900', fontSize: 12 },
  rowTitle: { color: '#fff', fontWeight: '800', fontSize: 13 },
  rowText: { color: '#8a8a90', fontSize: 12, lineHeight: 17, marginTop: 2 },
  positionCard: { paddingVertical: 14, marginBottom: 10 },
  mine: { borderColor: ORANGE },
  positionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  positionTitle: { color: '#fff', fontWeight: '900', fontSize: 14 },
  mineTag: { color: ORANGE, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  positionNote: { color: '#77777d', fontSize: 11, marginTop: 3 },
  weightRow: { flexDirection: 'row', alignItems: 'center', marginTop: 9 },
  weightName: { color: '#c4c4c9', fontSize: 12, width: 92 },
  barTrack: { flex: 1, height: 7, borderRadius: 4, backgroundColor: '#26262a', overflow: 'hidden' },
  bar: { height: 7, borderRadius: 4, backgroundColor: ORANGE },
  weightValue: { color: '#fff', fontWeight: '900', fontSize: 12, width: 40, textAlign: 'right' },
  small: { color: '#6f6f75', fontSize: 11, lineHeight: 16, marginTop: 2 },
  tableIntro: { paddingTop: 12, paddingBottom: 6 },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11 },
  tableLabel: { color: '#c4c4c9', fontSize: 13 },
  tableValue: { color: '#fff', fontWeight: '900', fontSize: 13 },
  list: { marginTop: 12, gap: 8 },
  bullet: { flexDirection: 'row', gap: 10 },
  bulletDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ORANGE, marginTop: 7 },
  bulletText: { flex: 1, color: '#9a9aa0', fontSize: 12, lineHeight: 18 },
  tierName: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  tierDot: { width: 12, height: 12, borderRadius: 6 },
  tip: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#1d1611', borderRadius: 16, padding: 14, marginTop: 26 },
  tipText: { flex: 1, color: '#c9b8ab', fontSize: 12, lineHeight: 17 },
});
