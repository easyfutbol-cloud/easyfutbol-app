import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { L } from './leagueTheme';

// Paleta de gráficas validada sobre el fondo oscuro de la liga (dataviz validate_palette):
// dos polos (naranja/azul) y gris neutro para el punto medio y el contexto.
export const CHART = {
  a: '#F2600F',
  b: '#4C8DF6',
  neutral: '#5C616A',
  context: 'rgba(255,255,255,0.16)',
  grid: 'rgba(255,255,255,0.06)',
  axis: '#6B7079',
};

// Barras verticales con media; tocar una barra muestra su valor.
export function BarChart({ data, height = 150, unit = '', averageLabel = 'Media' }) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(null);
  const max = Math.max(1, ...data.map((item) => item.value));
  const avg = data.reduce((sum, item) => sum + item.value, 0) / (data.length || 1);
  const top = 18;
  const bottom = 22;
  const plot = height - top - bottom;
  const slot = width / (data.length || 1);
  const barWidth = Math.min(34, slot * 0.56);
  const y = (value) => top + plot - (value / max) * plot;

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={{ height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          {[0.5, 1].map((fraction) => (
            <Line key={fraction} x1={0} x2={width} y1={y(max * fraction)} y2={y(max * fraction)} stroke={CHART.grid} strokeWidth={1} />
          ))}
          {data.map((item, index) => {
            const x = slot * index + (slot - barWidth) / 2;
            const barTop = y(item.value);
            const h = Math.max(2, top + plot - barTop);
            const active = selected === index;
            return (
              <React.Fragment key={item.label}>
                <Path d={roundedTopRect(x, top + plot - h, barWidth, h, 4)} fill={CHART.a} opacity={selected === null || active ? 1 : 0.45} />
                {(active || selected === null) && (
                  <SvgText x={x + barWidth / 2} y={barTop - 5} fontSize={11} fontWeight="700" fill={active ? L.text : L.muted} textAnchor="middle">{item.value}</SvgText>
                )}
                <SvgText x={x + barWidth / 2} y={height - 6} fontSize={10} fontWeight="600" fill={CHART.axis} textAnchor="middle">{item.label}</SvgText>
              </React.Fragment>
            );
          })}
          <Line x1={0} x2={width} y1={y(avg)} y2={y(avg)} stroke={L.soft} strokeWidth={1} strokeDasharray="4 4" />
        </Svg>
      )}
      <View style={[StyleSheet.absoluteFill, styles.hitRow]}>
        {data.map((item, index) => (
          <Pressable key={item.label} style={styles.hit} onPress={() => setSelected(selected === index ? null : index)} accessibilityLabel={`${item.label}: ${item.value} ${unit}`} />
        ))}
      </View>
      </View>
      <Text style={styles.caption}>— — {averageLabel}: {avg.toFixed(1)} {unit}</Text>
    </View>
  );
}

// Líneas de evolución: la serie destacada en color, el resto como contexto gris.
// Tocar el gráfico fija una jornada y muestra los valores.
export function LineChart({ series, xLabels, height = 190, yMax }) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(null);
  const max = yMax || Math.max(1, ...series.flatMap((item) => item.values));
  const left = 22;
  const right = 12;
  const top = 12;
  const bottom = 22;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const steps = Math.max(1, xLabels.length - 1);
  const x = (index) => left + (index / steps) * plotW;
  const y = (value) => top + plotH - (value / max) * plotH;
  const ticks = [0, Math.round(max / 2), max];
  const ordered = [...series].sort((a, b) => Number(!!a.color) - Number(!!b.color));
  const onTouch = (event) => {
    if (!plotW) return;
    const index = Math.round(((event.nativeEvent.locationX - left) / plotW) * steps);
    setSelected(Math.max(0, Math.min(steps, index)));
  };

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && (
        <Pressable onPress={onTouch}>
          <Svg width={width} height={height}>
            {ticks.map((tick) => (
              <React.Fragment key={tick}>
                <Line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} stroke={CHART.grid} strokeWidth={1} />
                <SvgText x={left - 6} y={y(tick) + 3} fontSize={9} fill={CHART.axis} textAnchor="end">{tick}</SvgText>
              </React.Fragment>
            ))}
            {xLabels.map((label, index) => (
              <SvgText key={label} x={x(index)} y={height - 6} fontSize={10} fontWeight="600" fill={selected === index ? L.text : CHART.axis} textAnchor="middle">{label}</SvgText>
            ))}
            {selected !== null && <Line x1={x(selected)} x2={x(selected)} y1={top} y2={top + plotH} stroke={L.subtle} strokeWidth={1} />}
            {ordered.map((item) => {
              const d = item.values.map((value, index) => `${index ? 'L' : 'M'}${x(index)},${y(value)}`).join(' ');
              return <Path key={item.id} d={d} stroke={item.color || CHART.context} strokeWidth={item.color ? 2.5 : 1.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />;
            })}
            {ordered.filter((item) => item.color).map((item) => {
              const index = selected ?? item.values.length - 1;
              return <Circle key={item.id} cx={x(index)} cy={y(item.values[index])} r={4.5} fill={item.color} stroke={L.surface} strokeWidth={2} />;
            })}
          </Svg>
        </Pressable>
      )}
      {selected !== null && (
        <View style={styles.tooltip}>
          <Text style={styles.tooltipTitle}>{xLabels[selected]}</Text>
          {series.filter((item) => item.color).map((item) => (
            <View key={item.id} style={styles.tooltipRow}>
              <View style={[styles.swatch, { backgroundColor: item.color }]} />
              <Text style={styles.tooltipText} numberOfLines={1}>{item.label}</Text>
              <Text style={styles.tooltipValue}>{item.values[selected]} pts</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// Barra 100% apilada con huecos de 2px y leyenda con etiqueta directa.
export function SplitBar({ segments }) {
  const [width, setWidth] = useState(0);
  const total = segments.reduce((sum, item) => sum + item.value, 0) || 1;
  const gap = 2;
  let cursor = 0;
  return (
    <View>
      <View style={styles.split} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && (
          <Svg width={width} height={14}>
            {segments.map((item, index) => {
              const w = Math.max(0, (item.value / total) * width - (index < segments.length - 1 ? gap : 0));
              const rect = <Rect key={item.label} x={cursor} y={0} width={w} height={14} rx={4} fill={item.color} />;
              cursor += w + gap;
              return rect;
            })}
          </Svg>
        )}
      </View>
      <View style={styles.legend}>
        {segments.map((item) => (
          <View key={item.label} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: item.color }]} />
            <Text style={styles.legendLabel}>{item.label}</Text>
            <Text style={styles.legendValue}>{item.value} · {Math.round((item.value / total) * 100)}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// Comparativa local/visitante de una métrica: dos barras desde el centro.
export function CompareBar({ label, home, away, format = (value) => value, max }) {
  const top = max || Math.max(1, home, away);
  const homeLeads = home > away;
  const awayLeads = away > home;
  return (
    <View style={styles.compare}>
      <View style={styles.compareHead}>
        <Text style={[styles.compareValue, homeLeads && styles.compareLead]}>{format(home)}</Text>
        <Text style={styles.compareLabel}>{label}</Text>
        <Text style={[styles.compareValue, styles.alignRight, awayLeads && styles.compareLead]}>{format(away)}</Text>
      </View>
      <View style={styles.compareBars}>
        <View style={[styles.compareTrack, styles.trackLeft]}>
          <View style={[styles.compareFill, { width: `${(home / top) * 100}%`, backgroundColor: CHART.a, opacity: awayLeads ? 0.5 : 1 }]} />
        </View>
        <View style={styles.compareTrack}>
          <View style={[styles.compareFill, { width: `${(away / top) * 100}%`, backgroundColor: CHART.b, opacity: homeLeads ? 0.5 : 1 }]} />
        </View>
      </View>
    </View>
  );
}

// Barras divergentes: lo de la izquierda (en contra) y lo de la derecha (a favor) desde un eje común.
export function DivergingRow({ leftValue, rightValue, max, children }) {
  return (
    <View style={styles.divRow}>
      <View style={styles.divLabel}>{children}</View>
      <View style={styles.divBars}>
        <View style={[styles.divSide, styles.trackLeft]}>
          <Text style={styles.divValue}>{leftValue}</Text>
          <View style={[styles.divFill, { width: `${(leftValue / max) * 78}%`, backgroundColor: CHART.b }]} />
        </View>
        <View style={styles.divAxis} />
        <View style={styles.divSide}>
          <View style={[styles.divFill, { width: `${(rightValue / max) * 78}%`, backgroundColor: CHART.a }]} />
          <Text style={styles.divValue}>{rightValue}</Text>
        </View>
      </View>
    </View>
  );
}

// Anillo de progreso (p. ej. precisión de tiro).
export function Ring({ value, size = 64, color = CHART.a, label }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={CHART.grid} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c * Math.max(0, Math.min(1, value))} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={styles.ringValue}>{label ?? `${Math.round(value * 100)}%`}</Text>
    </View>
  );
}

function roundedTopRect(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + radius} Q${x},${y} ${x + radius},${y} L${x + w - radius},${y} Q${x + w},${y} ${x + w},${y + radius} L${x + w},${y + h} Z`;
}

const styles = StyleSheet.create({
  hitRow: { flexDirection: 'row' },
  hit: { flex: 1 },
  caption: { color: L.muted, fontSize: 11, marginTop: 6 },
  tooltip: { marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: L.raised, borderWidth: 1, borderColor: L.line, gap: 4 },
  tooltipTitle: { color: L.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  tooltipRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tooltipText: { flex: 1, color: L.soft, fontSize: 12, fontWeight: '600' },
  tooltipValue: { color: L.text, fontSize: 12, fontWeight: '800' },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  split: { height: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendLabel: { color: L.soft, fontSize: 12, fontWeight: '600' },
  legendValue: { color: L.muted, fontSize: 12 },
  compare: { paddingVertical: 8 },
  compareHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  compareValue: { width: 54, color: L.soft, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  compareLead: { color: L.text, fontWeight: '900' },
  compareLabel: { flex: 1, color: L.muted, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  alignRight: { textAlign: 'right' },
  compareBars: { flexDirection: 'row', gap: 4 },
  compareTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.05)', overflow: 'hidden' },
  trackLeft: { flexDirection: 'row-reverse' },
  compareFill: { height: '100%', borderRadius: 4 },
  divRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  divLabel: { width: 54, flexDirection: 'row', alignItems: 'center', gap: 6 },
  divBars: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  divSide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  divAxis: { width: 1, height: 18, backgroundColor: L.subtle, marginHorizontal: 2 },
  divFill: { height: 10, borderRadius: 4 },
  divValue: { color: L.soft, fontSize: 11, fontWeight: '700', minWidth: 14, textAlign: 'center' },
  ringValue: { color: L.text, fontSize: 14, fontWeight: '900' },
});
