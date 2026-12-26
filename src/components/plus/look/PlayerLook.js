// Lo que lleva puesto un socio Plus: foto con marco (LookAvatar), placa a todo
// el ancho (PlayerPlate) y la placa sola (PlateArt). Quien no lleva marco Plus
// conserva el que canjeó con EasyPoints.
import React, { useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { FramedAvatar } from '../../engagement/Cosmetics';
import { useNativeLegendClock } from '../../profile/legendMotion';
import { SocialAvatar } from '../../social/SocialComponents';
import { hasPlusFrame, paintFor } from '../../../utils/plusLook';
import { withAlpha } from '../../../utils/profileTheme';
import LookLayers from './LookLayers';
import { FRAME_BOX, FRAME_PHOTO, PLATE_H, PLATE_W, frameLayers, plateLayers } from './lookArt';

/**
 * Marco alrededor de la foto (`children`, de `size`). Ocupa lo mismo que el
 * aro liso de siempre (size + 2·ring): el dibujo sobresale sin mover nada.
 */
export function LookAvatar({ look, frame, size, ring = Math.max(3, Math.round(size * 0.06)), animated = false, children }) {
  const plus = hasPlusFrame(look);
  const clock = useNativeLegendClock(animated && plus);
  if (!plus) return <FramedAvatar frame={frame} size={size} ring={ring}>{children}</FramedAvatar>;
  const u = size / FRAME_PHOTO;
  const box = size + ring * 2;
  const offset = (box - FRAME_BOX * u) / 2;
  return (
    <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: offset, top: offset, width: FRAME_BOX * u, height: FRAME_BOX * u }}>
        <LookLayers layers={frameLayers(look.frame)} paint={paintFor(look.paint)} width={FRAME_BOX} height={FRAME_BOX} u={u} clock={clock} />
      </View>
      {children}
    </View>
  );
}

/** Solo el dibujo de la placa, llenando su hueco. `fade`: oscurece la izquierda para leer encima. */
export function PlateArt({ plate, paint: paintKey, animated = false, fade = false, radius = 16, style, children }) {
  const [size, setSize] = useState(null);
  const paint = paintFor(paintKey);
  const layers = plateLayers(plate);
  const clock = useNativeLegendClock(animated && layers.length > 0);
  const u = size ? Math.max(size.width / PLATE_W, size.height / PLATE_H) : 0;
  const box = useRef(null);
  const resize = (width, height) => {
    if (!(width > 0 && height > 0)) return;
    setSize((old) => (old && Math.abs(old.width - width) <= 0.5 && Math.abs(old.height - height) <= 0.5 ? old : { width, height }));
  };
  // Se mide también al montar: a veces onLayout no llega y la placa se quedaba sin dibujo.
  useLayoutEffect(() => { box.current?.measure?.((x, y, width, height) => resize(width, height)); }, []);
  return (
    <View ref={box} onLayout={({ nativeEvent: { layout } }) => resize(layout.width, layout.height)} style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: paint.d }, style]}>
      <LinearGradient colors={[paint.d, paint.d, paint.x]} locations={[0, 0.3, 1]} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.7 }} style={StyleSheet.absoluteFill} />
      {u ? (
        <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: (size.height - PLATE_H * u) / 2, width: PLATE_W * u, height: PLATE_H * u }}>
          <LookLayers layers={layers} paint={paint} width={PLATE_W} height={PLATE_H} u={u} clock={clock} />
        </View>
      ) : null}
      {fade ? <LinearGradient pointerEvents="none" colors={[paint.d, withAlpha(paint.d, 0.75), withAlpha(paint.d, 0)]} locations={[0.24, 0.5, 0.8]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
      {children}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1.5, borderColor: withAlpha(paint.m, 0.85) }]} />
    </View>
  );
}

/**
 * Placa de jugador. `value`/`unit`: número de la derecha (goles, total…); si no
 * se pasa, el contador que haya elegido el socio. `right`: lo que haga falta al
 * lado (posición, añadir amigo…).
 */
export function PlayerPlate({ look, name, avatarUrl, frame, meta, value, unit, right, height = 68, animated = false, onPress, onLongPress, accessibilityLabel, accessibilityHint, style }) {
  const paint = paintFor(look.paint);
  const photo = Math.round(height * 0.6);
  const number = value ?? look.counter?.value;
  const numberUnit = value != null ? unit : look.counter?.unit;
  const content = (
    <PlateArt plate={look.plate} paint={look.paint} animated={animated} fade style={{ minHeight: height, justifyContent: 'center' }}>
      <View style={[styles.row, { paddingLeft: Math.round(photo * 0.3) }]}>
        <LookAvatar look={look} frame={frame} size={photo} ring={3} animated={animated}>
          <SocialAvatar uri={avatarUrl} name={name} size={photo} />
        </LookAvatar>
        <View style={styles.copy}>
          <Text numberOfLines={1} style={styles.name}>{name}</Text>
          {look.title ? <Text numberOfLines={1} style={[styles.title, { color: paint.l }]}>{look.title}</Text> : null}
          {meta ? <Text numberOfLines={1} style={styles.meta}>{meta}</Text> : null}
        </View>
        {number != null ? (
          <View style={[styles.value, { borderColor: withAlpha(paint.l, 0.8) }]}>
            <Text style={styles.valueText}>{number}</Text>
            {numberUnit ? <Text style={[styles.valueUnit, { color: paint.l }]}>{numberUnit}</Text> : null}
          </View>
        ) : null}
        {right}
      </View>
    </PlateArt>
  );
  if (!onPress && !onLongPress) return <View style={style} accessible={Boolean(accessibilityLabel)} accessibilityLabel={accessibilityLabel}>{content}</View>;
  return (
    <TouchableOpacity style={style} onPress={onPress} onLongPress={onLongPress} delayLongPress={300} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={accessibilityLabel || name} accessibilityHint={accessibilityHint}>
      {content}
    </TouchableOpacity>
  );
}

const shadow = { textShadowColor: 'rgba(0,0,0,0.85)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 };
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingRight: 12, paddingVertical: 7 },
  copy: { flex: 1, minWidth: 0 },
  name: { color: '#fff', fontSize: 16, fontWeight: '900', ...shadow },
  title: { fontSize: 12, fontWeight: '800', marginTop: 2, ...shadow },
  meta: { color: '#e4e6ea', fontSize: 11, fontWeight: '700', marginTop: 2, ...shadow },
  value: { minWidth: 48, alignItems: 'center', backgroundColor: 'rgba(6,6,8,0.8)', borderWidth: 1, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 5 },
  valueText: { color: '#fff', fontSize: 17, fontWeight: '900' },
  valueUnit: { fontSize: 10, fontWeight: '800' },
});
