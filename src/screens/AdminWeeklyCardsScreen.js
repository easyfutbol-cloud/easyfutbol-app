import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import WeeklyCard from '../components/profile/WeeklyCard';
import { LEVEL_NAMES, SPECIAL_CARDS, WEEKLY_CARDS_2027 } from '../utils/weeklyCardCalendar2027';

// Cartas semanales de 2027 tal y como las verá el jugador, para que los admins
// revisen los diseños según se van subiendo. Las que aún no tienen ilustración
// propia salen como "pendientes" (se pueden mostrar con el filtro).

const DEMO_CARD = {
  overall: 73,
  tier: 'gold',
  position: 'forward',
  matches_played: 12,
  attributes: [
    { key: 'g', label: 'GOL', value: 77 }, { key: 'a', label: 'ASI', value: 70 }, { key: 'p', label: 'PAR', value: 63 },
    { key: 'v', label: 'VIC', value: 75 }, { key: 'm', label: 'MVP', value: 67 }, { key: 'e', label: 'EXP', value: 74 },
  ],
};
const SEDE_NAMES = { valladolid: 'Valladolid', asturias: 'Asturias' };
const ALL = [...SPECIAL_CARDS, ...WEEKLY_CARDS_2027];
const isDesigned = (card) => Boolean(card.art);

function CardTile({ card, width, onOpen }) {
  const pending = !isDesigned(card);
  return (
    <TouchableOpacity style={[styles.tile, { width }]} onPress={() => onOpen(card)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`Ver ${card.title}`}>
      <View style={pending && styles.pending}>
        <WeeklyCard theme={card} card={DEMO_CARD} name="Jugador" width={width} animated={false} />
      </View>
      <Text style={styles.tileWeek}>{card.week ? `Semana ${card.week}` : 'Especial'} · {card.dates}</Text>
      <Text style={styles.tileTitle} numberOfLines={2}>{card.title}</Text>
      <View style={styles.chips}>
        {card.level === 'legendary' ? <Text style={[styles.chip, styles.chipLegend]}>{LEVEL_NAMES.legendary}</Text> : null}
        {card.sede ? <Text style={styles.chip}>{SEDE_NAMES[card.sede] || card.sede}</Text> : null}
        {pending ? <Text style={[styles.chip, styles.chipPending]}>Pendiente</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

export default function AdminWeeklyCardsScreen({ navigation }) {
  const { width: screenWidth } = useWindowDimensions();
  const [showPending, setShowPending] = useState(false);
  const [open, setOpen] = useState(null);
  const tileWidth = Math.floor((Math.min(screenWidth, 560) - 16 * 2 - 12) / 2);
  const designed = ALL.filter(isDesigned).length;
  const legendaries = ALL.filter((c) => isDesigned(c) && c.level === 'legendary').length;
  const cards = useMemo(() => (showPending ? ALL : ALL.filter(isDesigned)), [showPending]);

  const header = (
    <View>
      <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()} accessibilityRole="button">
        <Ionicons name="chevron-back" size={18} color="#ccc" />
        <Text style={styles.backText}>Panel</Text>
      </TouchableOpacity>
      <Text style={styles.screenTitle}>Cartas 2027</Text>
      <Text style={styles.screenSubtitle}>
        {designed} de {ALL.length} diseñadas · {legendaries} legendarias. Toca una carta para verla en grande, con su animación.
      </Text>
      <View style={styles.filters}>
        <TouchableOpacity style={[styles.filter, !showPending && styles.filterActive]} onPress={() => setShowPending(false)} accessibilityRole="button">
          <Text style={[styles.filterText, !showPending && styles.filterTextActive]}>Diseñadas</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.filter, showPending && styles.filterActive]} onPress={() => setShowPending(true)} accessibilityRole="button">
          <Text style={[styles.filterText, showPending && styles.filterTextActive]}>Todo el año</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const bigWidth = Math.min(screenWidth - 48, 360);
  return (
    <View style={styles.container}>
      <FlatList
        data={cards}
        keyExtractor={(card) => card.key}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.content}
        ListHeaderComponent={header}
        renderItem={({ item }) => <CardTile card={item} width={tileWidth} onOpen={setOpen} />}
        initialNumToRender={6}
        windowSize={5}
      />
      <Modal visible={Boolean(open)} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel="Cerrar">
          {open ? (
            <View style={styles.big}>
              <WeeklyCard theme={open} card={DEMO_CARD} name="Jugador" width={bigWidth} animated />
              <Text style={styles.bigTitle}>{open.title}</Text>
              <Text style={styles.bigMeta}>
                {open.week ? `Semana ${open.week}` : 'Especial'} · {open.dates}
                {open.sede ? ` · ${SEDE_NAMES[open.sede] || open.sede}` : ''} · {LEVEL_NAMES[open.level] || open.level}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 48 },
  row: { gap: 12 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  backText: { color: '#ccc', fontSize: 13, fontWeight: '700' },
  screenTitle: { color: '#fff', fontSize: 24, fontWeight: '900' },
  screenSubtitle: { color: '#999', fontSize: 13, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  filter: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#141414', borderWidth: 1, borderColor: '#262626' },
  filterActive: { backgroundColor: '#ff5a00', borderColor: '#ff5a00' },
  filterText: { color: '#ccc', fontSize: 12, fontWeight: '800' },
  filterTextActive: { color: '#000' },
  tile: { marginBottom: 20 },
  pending: { opacity: 0.45 },
  tileWeek: { color: '#888', fontSize: 11, fontWeight: '700', marginTop: 8 },
  tileTitle: { color: '#fff', fontSize: 13, fontWeight: '900', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  chip: { color: '#ddd', fontSize: 10, fontWeight: '800', backgroundColor: '#222', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, overflow: 'hidden' },
  chipLegend: { color: '#000', backgroundColor: '#ffd56b' },
  chipPending: { color: '#999', backgroundColor: '#1a1a1a' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.92)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  big: { alignItems: 'center' },
  bigTitle: { color: '#fff', fontSize: 18, fontWeight: '900', marginTop: 18, textAlign: 'center' },
  bigMeta: { color: '#999', fontSize: 12, marginTop: 4, textAlign: 'center' },
});
