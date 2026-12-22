// Gráficos del Informe del jugador (Plus). Arriba se elige qué mirar y de
// cuándo; todo lo de debajo cambia a la vez. Los datos ya están en la app, así
// que filtrar no pide nada al servidor.
import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { METRICS, RANGES, byMonth, inRange, metricSummary, metricsOf, records, results, teamShare, winImpact, winsBy } from '../../utils/reportCharts';
import { Section } from './PlayerReport';
import { PLUS, RESULT_COLORS } from './plusTheme';

const RESULT = { win: ['V', 'Victoria'], draw: ['E', 'Empate'], loss: ['D', 'Derrota'] };
const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const PLOT = 120;
const LIST_STEP = 20;
const decimal = (value) => String(value).replace('.', ',');
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const capital = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;
const dayOf = (value) => new Date(value).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
const amount = (metric, n) => count(n, METRICS[metric].one, METRICS[metric].many);

function Chips({ options, value, onChange, label }) {
  return (
    <View style={styles.chips} accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map((option) => {
        const on = option.key === value;
        return (
          <TouchableOpacity key={option.key} onPress={() => onChange(option.key)} style={[styles.chip, on && styles.chipOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1} adjustsFontSizeToFit>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** Una barra por partido; al tocarla se ve cuál es. La línea es la media. */
function MatchBars({ list, metric, average, onOpenMatch }) {
  const scroll = useRef(null);
  const [picked, setPicked] = useState(null);
  const current = list.find((m) => m.match_id === picked) || list[list.length - 1];
  const max = Math.max(1, ...list.map((m) => m[metric]));
  const scrolls = list.length > 10;
  const bars = (
    <View style={[styles.plot, scrolls ? { width: list.length * 30 } : { flex: 1 }]}>
      <View style={[styles.average, { bottom: 24 + (average / max) * PLOT }]} pointerEvents="none" />
      {list.map((m) => {
        const on = m.match_id === current.match_id;
        return (
          <TouchableOpacity key={m.match_id} activeOpacity={0.8} onPress={() => setPicked(m.match_id)} style={styles.barHit}
            accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dayOf(m.starts_at)}: ${amount(metric, m[metric])}${m.result ? `, ${RESULT[m.result][1].toLowerCase()}` : ''}`}>
            <View style={[styles.bar, { height: m[metric] ? (m[metric] / max) * PLOT : 3 }, !m[metric] && styles.barEmpty, on && styles.barOn]} />
            <Text style={[styles.barResult, on && { color: '#fff' }]}>{m.result ? RESULT[m.result][0] : '·'}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
  return (
    <>
      <View style={styles.chart}>
        <View style={styles.axis}><Text style={styles.axisText}>{max}</Text><Text style={styles.axisText}>0</Text></View>
        {scrolls ? (
          <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => scroll.current?.scrollToEnd?.({ animated: false })}>{bars}</ScrollView>
        ) : bars}
      </View>
      <TouchableOpacity style={styles.picked} onPress={() => onOpenMatch(current.match_id)} accessibilityRole="button" accessibilityLabel={`Abrir ${current.title}`}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pickedTitle} numberOfLines={1}>{dayOf(current.starts_at)} · {amount(metric, current[metric])}</Text>
          <Text style={styles.text} numberOfLines={1}>{[current.result ? RESULT[current.result][1] : null, current.title].filter(Boolean).join(' · ')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={PLUS.muted} />
      </TouchableOpacity>
    </>
  );
}

function Months({ data }) {
  const max = Math.max(0.1, ...data.map((m) => m.average));
  return (
    <View style={[styles.plot, { gap: 10 }]}>
      {data.map((m) => (
        <View key={m.month} style={styles.monthCol} accessible accessibilityLabel={`${SHORT_MONTHS[Number(m.month.slice(5)) - 1]}: ${decimal(m.average)} por partido en ${count(m.matches, 'partido', 'partidos')}`}>
          <Text style={styles.monthValue}>{decimal(m.average)}</Text>
          <View style={[styles.bar, { height: Math.max(3, (m.average / max) * (PLOT - 24)) }, !m.average && styles.barEmpty]} />
          <Text style={styles.barResult}>{SHORT_MONTHS[Number(m.month.slice(5)) - 1]}</Text>
        </View>
      ))}
    </View>
  );
}

function Results({ data }) {
  const parts = [['win', data.wins, 'victorias', 'victoria'], ['draw', data.draws, 'empates', 'empate'], ['loss', data.losses, 'derrotas', 'derrota']].filter(([, n]) => n);
  return (
    <>
      <View style={styles.bigRow}><Text style={styles.big}>{data.rate} %</Text><Text style={styles.bigText}>de victorias en {count(data.matches, 'partido', 'partidos')}</Text></View>
      <View style={styles.stack} accessible accessibilityLabel={parts.map(([, n, many, one]) => count(n, one, many)).join(', ')}>
        {parts.map(([key, n]) => <View key={key} style={[styles.stackPart, { flex: n, backgroundColor: RESULT_COLORS[key] }]} />)}
      </View>
      <View style={styles.legend}>
        {parts.map(([key, n, many, one]) => <View key={key} style={styles.legendItem}><View style={[styles.dot, { backgroundColor: RESULT_COLORS[key] }]} /><Text style={styles.legendText}>{count(n, one, many)}</Text></View>)}
      </View>
    </>
  );
}

function RateRow({ label, data }) {
  return (
    <View style={styles.rate} accessible accessibilityLabel={`${label}: ${data.rate} por ciento de victorias, ${data.wins} de ${data.matches}`}>
      <View style={styles.rateTop}><Text style={styles.rateLabel} numberOfLines={1}>{label}</Text><Text style={styles.text}>{data.wins} de {data.matches}</Text><Text style={styles.rateValue}>{data.rate} %</Text></View>
      <View style={styles.track}><View style={[styles.fill, { width: `${data.rate}%` }]} /></View>
    </View>
  );
}

function MatchList({ list, metrics, onOpenMatch }) {
  const [shown, setShown] = useState(0);
  if (!shown) return <TouchableOpacity style={styles.more} onPress={() => setShown(LIST_STEP)} accessibilityRole="button"><Text style={styles.moreText}>Ver la lista de partidos</Text></TouchableOpacity>;
  const rows = [...list].reverse();
  return (
    <Section title="Partido a partido">
      <View style={styles.row}>
        <Text style={[styles.head, { flex: 1, textAlign: 'left' }]}>Partido</Text>
        {metrics.map((key) => <Text key={key} style={styles.head}>{METRICS[key].label.slice(0, 3)}</Text>)}
        <Text style={styles.head}>Res</Text>
      </View>
      {rows.slice(0, shown).map((m) => (
        <TouchableOpacity key={m.match_id} style={[styles.row, styles.rowLine]} onPress={() => onOpenMatch(m.match_id)} accessibilityRole="button"
          accessibilityLabel={[dayOf(m.starts_at), m.title, ...metrics.map((key) => amount(key, m[key])), m.result ? RESULT[m.result][1] : null].filter(Boolean).join(', ')}>
          <View style={{ flex: 1 }}><Text style={styles.rowDay}>{dayOf(m.starts_at)}{m.is_mvp ? ' · MVP' : ''}</Text><Text style={styles.rowTitle} numberOfLines={1}>{m.field || m.title}</Text></View>
          {metrics.map((key) => <Text key={key} style={styles.cell}>{m[key]}</Text>)}
          <Text style={styles.cell}>{m.result ? RESULT[m.result][0] : '–'}</Text>
        </TouchableOpacity>
      ))}
      {shown < rows.length ? <TouchableOpacity style={styles.more} onPress={() => setShown(shown + LIST_STEP)} accessibilityRole="button"><Text style={styles.moreText}>Ver más</Text></TouchableOpacity> : null}
    </Section>
  );
}

export default function ReportCharts({ series = [], keeper = false, onOpenMatch }) {
  const metrics = metricsOf(series);
  const [metric, setMetric] = useState(keeper && metrics.includes('saves') ? 'saves' : 'goals');
  const [range, setRange] = useState('last10');
  if (!series.length) return <Section title="Aún no hay partidos que dibujar"><Text style={styles.text}>Juega, y cuando se publique el acta verás aquí tus gráficos.</Text></Section>;
  const list = inRange(series, range);
  const info = METRICS[metric];
  const summary = metricSummary(list, metric);
  const months = byMonth(list, metric);
  const result = results(list);
  const impact = winImpact(list, metric);
  const share = teamShare(list);
  const days = winsBy(list, 'weekday');
  const fields = winsBy(list, 'field');
  const best = records(series);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 8 }}>
        <Chips label="Qué mirar" options={metrics.map((key) => ({ key, label: METRICS[key].label }))} value={metric} onChange={setMetric} />
        <Chips label="De cuándo" options={RANGES} value={range} onChange={setRange} />
      </View>
      {!summary ? <Section title="Sin partidos en este tiempo"><Text style={styles.text}>No has jugado en los últimos 3 meses. Elige «Todo» para ver los anteriores.</Text></Section> : (
        <>
          <Section title={`${info.label} por partido`} note={`La línea es tu media. Toca una barra para ver el partido. V, E y D: victoria, empate y derrota.${list.length > 10 ? ' Desliza para ver los anteriores.' : ''}`}>
            <View style={styles.bigRow}>
              <Text style={styles.big}>{decimal(summary.average)}</Text>
              <Text style={styles.bigText}>de media: {amount(metric, summary.total)} en {count(summary.matches, 'partido', 'partidos')}. {summary.with ? `${capital(info.did)} en ${summary.with}.` : ''}</Text>
            </View>
            <MatchBars key={`${metric}-${range}`} list={list} metric={metric} average={summary.average} onOpenMatch={onOpenMatch} />
          </Section>
          {months.length > 1 ? <Section title="Mes a mes" note={`${info.label} por partido en cada mes que jugaste.`}><Months data={months} /></Section> : null}
          {result ? <Section title="Resultados"><Results data={result} /></Section> : null}
          {impact ? (
            <Section title={`Victorias cuando ${info.now}`} note="Partidos que ganó tu equipo en cada caso.">
              <RateRow label={`Cuando ${info.now}`} data={impact.did} />
              <RateRow label={`Cuando no ${info.now}`} data={impact.didNot} />
            </Section>
          ) : null}
          {share ? (
            <Section title="Tu parte en los goles" note={`Goles y asistencias en ${count(share.matches, 'partido', 'partidos')} con todos los goles bien apuntados.`}>
              <View style={styles.bigRow}><Text style={styles.big}>{share.rate} %</Text><Text style={styles.bigText}>de los goles de tu equipo: participaste en {share.involved} de {share.own}</Text></View>
              <View style={styles.track}><View style={[styles.fill, { width: `${share.rate}%` }]} /></View>
            </Section>
          ) : null}
          {days.length ? <Section title="Victorias por día" note="Solo días con al menos 3 partidos.">{days.map((day) => <RateRow key={day.label} label={capital(day.label)} data={day} />)}</Section> : null}
          {fields.length ? <Section title="Victorias por campo" note="Solo campos con al menos 3 partidos.">{fields.map((field) => <RateRow key={field.label} label={field.label} data={field} />)}</Section> : null}
        </>
      )}
      {best.length ? (
        <Section title="Tus récords" note="De todos tus partidos.">
          {best.map((record) => {
            const body = (
              <>
                <Text style={styles.recordValue}>{record.value}</Text>
                <View style={{ flex: 1 }}><Text style={styles.recordLabel}>{record.label}</Text>{record.match ? <Text style={styles.text} numberOfLines={1}>{dayOf(record.match.starts_at)} · {record.match.title}</Text> : null}</View>
                {record.match ? <Ionicons name="chevron-forward" size={18} color={PLUS.muted} /> : null}
              </>
            );
            return record.match
              ? <TouchableOpacity key={record.key} style={styles.record} onPress={() => onOpenMatch(record.match.match_id)} accessibilityRole="button">{body}</TouchableOpacity>
              : <View key={record.key} style={styles.record}>{body}</View>;
          })}
        </Section>
      ) : null}
      {list.length ? <MatchList key={range} list={list} metrics={metrics} onOpenMatch={onOpenMatch} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { color: PLUS.muted, fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: PLUS.wash },
  chipOn: { backgroundColor: PLUS.accent },
  chipText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  chipTextOn: { color: PLUS.ink },
  bigRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  big: { color: PLUS.bright, fontSize: 40, fontWeight: '900' },
  bigText: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '700', lineHeight: 21 },
  chart: { flexDirection: 'row', marginTop: 18 },
  axis: { width: 20, height: PLOT, justifyContent: 'space-between' },
  axisText: { color: PLUS.muted, fontSize: 11, fontWeight: '700' },
  plot: { flexDirection: 'row', alignItems: 'flex-end', height: PLOT + 24 },
  average: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.4)' },
  barHit: { flex: 1, height: PLOT + 24, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 16, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: 'rgba(205,191,232,0.45)' },
  barEmpty: { backgroundColor: 'rgba(255,255,255,0.18)' },
  barOn: { backgroundColor: PLUS.accent },
  barResult: { height: 24, lineHeight: 24, color: PLUS.muted, fontSize: 12, fontWeight: '800' },
  picked: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, backgroundColor: PLUS.wash, paddingHorizontal: 14, paddingVertical: 10, marginTop: 12 },
  pickedTitle: { color: '#fff', fontSize: 15, fontWeight: '900' },
  monthCol: { flex: 1, alignItems: 'center' },
  monthValue: { color: '#fff', fontSize: 14, fontWeight: '900', marginBottom: 5 },
  stack: { flexDirection: 'row', gap: 2, height: 16, marginTop: 14 },
  stackPart: { borderRadius: 4 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  rate: { marginBottom: 14 },
  rateTop: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  rateLabel: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '800' },
  rateValue: { minWidth: 56, color: PLUS.bright, fontSize: 18, fontWeight: '900', textAlign: 'right' },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.10)', marginTop: 8, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: PLUS.accent },
  record: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12 },
  recordValue: { width: 44, color: PLUS.bright, fontSize: 30, fontWeight: '900', textAlign: 'center' },
  recordLabel: { color: '#fff', fontSize: 15, fontWeight: '800' },
  more: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: PLUS.line },
  moreText: { color: PLUS.bright, fontSize: 15, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowLine: { minHeight: 54, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' },
  head: { width: 40, color: PLUS.muted, fontSize: 12, fontWeight: '800', textAlign: 'center', marginBottom: 6 },
  cell: { width: 40, color: '#fff', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  rowDay: { color: '#fff', fontSize: 14, fontWeight: '800' },
  rowTitle: { color: PLUS.muted, fontSize: 13 },
});
