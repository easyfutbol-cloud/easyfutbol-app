import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useReduceMotion } from '../profile/legendMotion';

// Barra fija abajo para reservar sin bajar hasta "Tu plaza". Se esconde cuando
// la tarjeta de reserva ya se ve en pantalla.
// mode: book | full | guest
export default function BookingBar({ visible, mode, ticketType, onPickType, whiteLeft, blackLeft, quantity = 1, maxQuantity = 1, onChangeQuantity, cost, canAfford, paying, onBook, onWaitlist, onLogin }) {
  const reduceMotion = useReduceMotion();
  const shown = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) { shown.setValue(visible ? 1 : 0); return; }
    Animated.timing(shown, { toValue: visible ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [visible, reduceMotion, shown]);

  const translateY = shown.interpolate({ inputRange: [0, 1], outputRange: [110, 0] });
  const plazas = `${quantity} plaza${quantity > 1 ? 's' : ''}`;

  let content;
  if (mode === 'guest') {
    content = (
      <>
        <Text style={[styles.info, { flex: 1 }]}>Inicia sesión para apuntarte</Text>
        <TouchableOpacity style={styles.cta} onPress={onLogin} accessibilityRole="button"><Text style={styles.ctaText}>Entrar</Text></TouchableOpacity>
      </>
    );
  } else if (mode === 'full') {
    content = (
      <>
        <View style={{ flex: 1 }}>
          <Text style={styles.info}>Partido completo</Text>
          <Text style={styles.sub}>Si se libera una plaza, entras solo</Text>
        </View>
        <TouchableOpacity style={styles.cta} onPress={onWaitlist} accessibilityRole="button"><Text style={styles.ctaText}>Lista de espera</Text></TouchableOpacity>
      </>
    );
  } else {
    const shirtName = ticketType === 'black' ? 'negra' : 'blanca';
    const option = (value, label, left) => {
      const full = left != null && Number(left) <= 0;
      const active = ticketType === value;
      return (
        <TouchableOpacity
          key={value}
          onPress={() => onPickType(value)}
          disabled={full}
          style={[styles.option, active && styles.optionActive, full && styles.optionFull]}
          accessibilityRole="radio"
          accessibilityState={{ selected: active, disabled: full }}
          accessibilityLabel={`Camiseta ${label.toLowerCase()}${full ? ', completa' : ''}`}
        >
          <View style={[styles.swatch, value === 'white' ? styles.swatchWhite : styles.swatchBlack]}>
            <Ionicons name="shirt" size={15} color={value === 'white' ? '#0d0d0f' : '#fff'} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.optionText, active && styles.optionTextActive]}>{label}</Text>
            <Text style={styles.optionSub}>{full ? 'Completa' : left != null ? `${left} libre${Number(left) === 1 ? '' : 's'}` : ''}</Text>
          </View>
          <Ionicons name={active ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={active ? '#FF5A00' : '#55555c'} />
        </TouchableOpacity>
      );
    };
    content = (
      <View style={{ flex: 1 }}>
        <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Elige tu camiseta">
          {option('white', 'Blanca', whiteLeft)}
          {option('black', 'Negra', blackLeft)}
        </View>
        <View style={styles.bookRow}>
          <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={`Número de entradas: ${quantity}`}>
            <TouchableOpacity onPress={() => onChangeQuantity?.(quantity - 1)} disabled={quantity <= 1} style={styles.stepBtn} hitSlop={6} accessibilityRole="button" accessibilityLabel="Una entrada menos">
              <Ionicons name="remove" size={20} color={quantity <= 1 ? '#4a4a52' : '#fff'} />
            </TouchableOpacity>
            <Text style={styles.stepValue}>{quantity}</Text>
            <TouchableOpacity onPress={() => onChangeQuantity?.(quantity + 1)} disabled={quantity >= maxQuantity} style={styles.stepBtn} hitSlop={6} accessibilityRole="button" accessibilityLabel="Una entrada más">
              <Ionicons name="add" size={20} color={quantity >= maxQuantity ? '#4a4a52' : '#fff'} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={[styles.cta, styles.ctaWide, paying && { opacity: 0.6 }]} onPress={onBook} disabled={paying} accessibilityRole="button" accessibilityState={{ busy: paying }} accessibilityLabel={canAfford ? `Reservar ${plazas} con camiseta ${shirtName} por ${cost} EasyPass` : undefined}>
            {canAfford && !paying ? (
              <View style={[styles.ctaSwatch, ticketType === 'black' ? styles.swatchBlack : styles.swatchWhite]}>
                <Ionicons name="shirt" size={12} color={ticketType === 'black' ? '#fff' : '#0d0d0f'} />
              </View>
            ) : null}
            <Text style={styles.ctaText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {paying ? 'Reservando…' : canAfford ? `Reservar ${plazas} · ${cost} EasyPass` : 'Comprar EasyPass'}
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.qty}>{`${plazas} con camiseta ${shirtName}`}</Text>
      </View>
    );
  }

  return (
    <Animated.View pointerEvents={visible ? 'box-none' : 'none'} style={[styles.wrap, { opacity: shown, transform: [{ translateY }] }]}>
      <View style={styles.bar}>{content}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingBottom: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, paddingLeft: 10, borderRadius: 20, backgroundColor: 'rgba(18,19,23,.97)', borderWidth: 1, borderColor: '#2a2d33', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 12 },
  info: { color: '#fff', fontSize: 14, fontWeight: '900' },
  sub: { color: '#9a9aa2', fontSize: 11, marginTop: 1 },
  cta: { minHeight: 48, paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#FF5A00', alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#0d0d0f', fontSize: 14, fontWeight: '900' },
  options: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  option: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, borderWidth: 2, borderColor: '#2a2d33', backgroundColor: '#1B1E24' },
  optionActive: { borderColor: '#FF5A00', backgroundColor: 'rgba(255,90,0,.12)' },
  optionFull: { opacity: 0.35 },
  optionText: { color: '#b4b4ba', fontSize: 14, fontWeight: '800' },
  optionTextActive: { color: '#fff', fontWeight: '900' },
  optionSub: { color: '#7d7d86', fontSize: 10, fontWeight: '700', marginTop: 1 },
  swatch: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  swatchWhite: { backgroundColor: '#f4f4f4', borderColor: '#fff' },
  swatchBlack: { backgroundColor: '#0b0b0d', borderColor: '#4a4a52' },
  ctaWide: { flex: 1, flexDirection: 'row', gap: 6, paddingHorizontal: 8 },
  bookRow: { flexDirection: 'row', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, borderColor: '#2a2d33', backgroundColor: '#1B1E24' },
  stepBtn: { width: 34, height: 48, alignItems: 'center', justifyContent: 'center' },
  stepValue: { color: '#fff', fontSize: 17, fontWeight: '900', minWidth: 18, textAlign: 'center' },
  ctaSwatch: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  qty: { color: '#9a9aa2', fontSize: 11, textAlign: 'center', marginTop: 6 },
});
