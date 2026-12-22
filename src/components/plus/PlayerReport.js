// El Informe del jugador (Plus): cuánto pesan sus goles, con quién se entiende,
// cuándo marca y cómo va de forma. Los apartados sin datos suficientes dicen
// cuánto falta en vez de enseñar un porcentaje que no significa nada.
import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ReportShareModal } from '../profile/CardStories';
import { SocialAvatar } from '../social/SocialComponents';
import { PLUS } from './plusTheme';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const PEERS = { goalkeeper: 'porteros', defender: 'defensas', midfielder: 'medios', forward: 'delanteros' };
const FORM_LABELS = { goals: 'Goles', assists: 'Asistencias', saves: 'Paradas' };
const THIRDS = ['Al principio', 'A mitad', 'Al final'];
const RESULT = { win: 'Victoria', loss: 'Derrota', draw: 'Empate' };
const decimal = (value) => String(value).replace('.', ',');
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function monthLabel(month) {
  const [year, m] = String(month || '').split('-');
  return MONTHS[Number(m) - 1] ? `${MONTHS[Number(m) - 1][0].toUpperCase()}${MONTHS[Number(m) - 1].slice(1)} ${year}` : '';
}

/** "+2 que en noviembre". null si el mes anterior no jugó o está igual. */
export function versus(current, previous, key, month) {
  if (!previous || current[key] === previous[key]) return null;
  const diff = current[key] - previous[key];
  const before = MONTHS[(Number(month.slice(5)) + 10) % 12];
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)} que en ${before}`;
}

/** Los golpes que hay detrás de "goles que deciden", solo los que tiene. */
export function decisiveDetail(d) {
  return [
    d.winners ? `${d.winners} para ganar` : null,
    d.equalizers ? `${d.equalizers} para empatar` : null,
    d.ahead ? `${d.ahead} para ponerse por delante` : null,
  ].filter(Boolean).join(' · ');
}

export function Section({ title, children, note }) {
  return (
    <LinearGradient colors={PLUS.card} style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      {children}
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </LinearGradient>
  );
}

function Pending({ title, pending, unit }) {
  return (
    <Section title={title}>
      <Text style={styles.text}>Llevas {pending.have} de los {pending.need} {unit} que hacen falta para que este dato sea fiable.</Text>
      <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(100, (pending.have / pending.need) * 100)}%` }]} /></View>
    </Section>
  );
}

function Month({ data, onPrev, onNext, onOpenMatch }) {
  const [sharing, setSharing] = useState(false);
  const tiles = [['matches', 'Partidos'], ['goals', 'Goles'], ['assists', 'Asistencias'], ...(data.saves ? [['saves', 'Paradas']] : [])];
  return (
    <LinearGradient colors={PLUS.hero} style={[styles.section, styles.month]}>
      <View style={styles.monthHeader}>
        <TouchableOpacity onPress={onPrev} disabled={!onPrev} style={[styles.arrow, !onPrev && styles.off]} accessibilityRole="button" accessibilityLabel="Mes anterior"><Ionicons name="chevron-back" size={22} color={PLUS.bright} /></TouchableOpacity>
        <Text style={styles.monthTitle} accessibilityRole="header">{monthLabel(data.month)}</Text>
        <TouchableOpacity onPress={onNext} disabled={!onNext} style={[styles.arrow, !onNext && styles.off]} accessibilityRole="button" accessibilityLabel="Mes siguiente"><Ionicons name="chevron-forward" size={22} color={PLUS.bright} /></TouchableOpacity>
      </View>
      <View style={styles.tiles}>
        {tiles.map(([key, label]) => (
          <View key={key} style={styles.tile}>
            <Text style={styles.tileValue}>{data[key]}</Text>
            <Text style={styles.tileLabel} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
            {versus(data, data.previous, key, data.month) ? <Text style={styles.tileDiff} numberOfLines={2}>{versus(data, data.previous, key, data.month)}</Text> : null}
          </View>
        ))}
      </View>
      <Text style={styles.record}>
        {count(data.wins, 'victoria', 'victorias')}, {count(data.draws, 'empate', 'empates')} y {count(data.losses, 'derrota', 'derrotas')}
        {data.mvps ? ` · ${count(data.mvps, 'MVP', 'MVP')}` : ''}
      </Text>
      {data.decisive ? <Text style={[styles.strong, { textAlign: 'center', marginTop: 6 }]}>{count(data.decisive, 'jugada tuya cambió', 'jugadas tuyas cambiaron')} un marcador</Text> : null}
      {data.best ? (
        <TouchableOpacity onPress={() => onOpenMatch(data.best.match_id)} style={styles.best} accessibilityRole="button">
          <Ionicons name="trophy" size={20} color={PLUS.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.bestTitle}>Tu mejor partido</Text>
            <Text style={styles.text} numberOfLines={2}>
              {[data.best.title, RESULT[data.best.result], data.best.goals ? count(data.best.goals, 'gol', 'goles') : null, data.best.assists ? count(data.best.assists, 'asistencia', 'asistencias') : null, data.best.saves ? count(data.best.saves, 'parada', 'paradas') : null, data.best.is_mvp ? 'MVP' : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={PLUS.muted} />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity onPress={() => setSharing(true)} style={styles.share} accessibilityRole="button"><Ionicons name="share-social" size={18} color={PLUS.ink} /><Text style={styles.shareText}>Compartir mi mes</Text></TouchableOpacity>
      {sharing ? <ReportShareModal visible onClose={() => setSharing(false)} data={data} label={monthLabel(data.month)} /> : null}
    </LinearGradient>
  );
}

function Decisive({ data }) {
  if (data.pending) return <Pending title="Goles que deciden" pending={data.pending} unit="goles o asistencias" />;
  const total = data.goals + data.assists;
  const all = data.of_goals + data.of_assists;
  return (
    <Section title="Goles que deciden" note={`Goles y asistencias en ${count(data.matches, 'partido', 'partidos')} con todos los goles bien apuntados.`}>
      <View style={styles.bigRow}>
        <Text style={styles.big}>{total}</Text>
        <Text style={styles.bigText}>de tus {all} goles y asistencias cambiaron el marcador</Text>
      </View>
      <View style={styles.track}><View style={[styles.fill, { width: `${(total / all) * 100}%` }]} /></View>
      {total ? <Text style={styles.strong}>{decisiveDetail(data)}</Text> : null}
    </Section>
  );
}

const STATES = { ahead: 'Ganando', level: 'Empatando', behind: 'Perdiendo' };

/** La diferencia entre marcadores, solo si es clara. */
export function stateHeadline(states) {
  if (states.length < 2) return null;
  const sorted = [...states].sort((a, b) => b.rate - a.rate);
  if (sorted[0].rate - sorted.at(-1).rate < 10) return 'Paras casi igual vaya como vaya el partido';
  return { ahead: 'Paras más cuando vais ganando', level: 'Paras más con el partido empatado', behind: 'Paras más cuando vais perdiendo' }[sorted[0].key];
}

function Keeper({ data, onOpenPlayer }) {
  if (data.pending) return <Pending title="Tu portería" pending={data.pending} unit="partidos con paradas" />;
  const saved = data.decided.wins + data.decided.draws;
  const facts = [
    [data.saves_per_match, 'paradas por partido'],
    data.against ? [data.against.per_match, 'goles encajados por partido'] : [data.best, 'paradas en tu mejor partido'],
    data.against?.save_rate != null ? [`${data.against.save_rate} %`, 'de tiros parados'] : null,
  ].filter(Boolean);
  return (
    <>
      <Section title="Tu portería" note={`Cuentan los ${data.matches} partidos en los que hiciste alguna parada y nadie de tu equipo paró más que tú.`}>
        <View style={styles.tiles}>
          {facts.map(([value, label]) => <View key={label} style={styles.tile}><Text style={styles.keeperValue} numberOfLines={1} adjustsFontSizeToFit>{decimal(value)}</Text><Text style={styles.keeperLabel}>{label}</Text></View>)}
        </View>
        {data.against ? <Text style={styles.strong}>{[`Tu récord: ${count(data.best, 'parada', 'paradas')}`, data.against.clean_sheets ? `${count(data.against.clean_sheets, 'partido', 'partidos')} sin encajar` : null].filter(Boolean).join(' · ')}</Text> : null}
      </Section>
      {saved ? (
        <Section title="Partidos que salvaste" note="Cuentan tus paradas después del gol de la victoria, si ganasteis por uno, o después del último gol, si empatasteis. Encajar ahí habría cambiado el resultado.">
          <View style={styles.bigRow}>
            <Text style={styles.big}>{saved}</Text>
            <Text style={styles.bigText}>{[data.decided.wins ? count(data.decided.wins, 'victoria', 'victorias') : null, data.decided.draws ? count(data.decided.draws, 'empate', 'empates') : null].filter(Boolean).join(' y ')} con paradas tuyas decisivas</Text>
          </View>
        </Section>
      ) : null}
      {data.conceded_thirds ? (
        <Section title="Cuándo te marcan" note={`Según la hora real de ${data.conceded_thirds.total} goles.`}>
          <Text style={styles.strong}>{data.conceded_thirds.worst == null ? 'Te marcan repartido durante el partido' : ['Te marcan más al principio', 'Te marcan más a mitad de partido', 'Te marcan más al final'][data.conceded_thirds.worst]}</Text>
          <Bars thirds={data.conceded_thirds.thirds} best={data.conceded_thirds.worst} />
        </Section>
      ) : null}
      {data.states.length ? (
        <Section title="Según el marcador" note="Paradas tuyas de todos los tiros a puerta: tus paradas más los goles que encajasteis.">
          {stateHeadline(data.states) ? <Text style={styles.strong}>{stateHeadline(data.states)}</Text> : null}
          {data.states.map((state) => (
            <View key={state.key} style={styles.state} accessible accessibilityLabel={`${STATES[state.key]}: ${state.rate} por ciento, ${state.saves} paradas de ${state.shots} tiros`}>
              <View style={styles.stateTop}><Text style={styles.formLabel}>{STATES[state.key]}</Text><Text style={styles.text}>{state.saves} de {state.shots}</Text><Text style={styles.stateRate}>{state.rate} %</Text></View>
              <View style={[styles.track, { marginTop: 6 }]}><View style={[styles.fill, { width: `${state.rate}%` }]} /></View>
            </View>
          ))}
        </Section>
      ) : null}
      {data.scorers.length ? (
        <Section title="Quién te marca más" note="Solo salen jugadores que comparten sus goles contigo.">
          {data.scorers.map((person) => <Person key={person.user_id} person={person} detail={`Te ha marcado ${count(person.goals, 'gol', 'goles')}`} total={person.goals} onOpen={onOpenPlayer} />)}
        </Section>
      ) : null}
    </>
  );
}

function Person({ person, detail, total, onOpen }) {
  return (
    <TouchableOpacity style={styles.link} onPress={() => onOpen(person.user_id)} accessibilityRole="button">
      <SocialAvatar uri={person.avatar_url} name={person.name} size={46} />
      <View style={{ flex: 1 }}>
        <Text style={styles.linkName} numberOfLines={1}>{person.nickname || String(person.name || '').split(' ')[0]}</Text>
        <Text style={styles.text}>{detail}</Text>
      </View>
      <Text style={styles.linkTotal}>{total}</Text>
    </TouchableOpacity>
  );
}

function Bars({ thirds, best }) {
  const max = Math.max(1, ...thirds);
  return (
    <View style={styles.bars}>
      {thirds.map((value, i) => (
        <View key={THIRDS[i]} style={styles.barCol} accessible accessibilityLabel={`${THIRDS[i]}: ${count(value, 'gol', 'goles')}`}>
          <Text style={styles.barValue}>{value}</Text>
          <View style={[styles.bar, { height: 8 + (value / max) * 62 }, best === i && styles.barBest]} />
          <Text style={styles.barLabel}>{THIRDS[i]}</Text>
        </View>
      ))}
    </View>
  );
}

function Links({ links, onOpenPlayer }) {
  if (!links.length) return null;
  return (
    <Section title="Tus conexiones" note="Solo salen jugadores que comparten sus goles y asistencias contigo.">
      {links.map((link) => {
        const detail = [link.to_me ? `Te ha dado ${count(link.to_me, 'gol', 'goles')}` : null, link.from_me ? `${link.to_me ? 'le' : 'Le'} has dado ${count(link.from_me, 'gol', 'goles')}` : null].filter(Boolean).join(' y ');
        return (
          <Person key={link.user_id} person={link} detail={detail} total={link.to_me + link.from_me} onOpen={onOpenPlayer} />
        );
      })}
    </Section>
  );
}

function Moments({ moments, places, keeper }) {
  const rows = [
    places.weekday ? { icon: 'calendar', text: `Los ${places.weekday.label}${/[^s]$/.test(places.weekday.label) ? 's' : ''} ganas el ${places.weekday.win_rate} %`, sub: `Tu media es el ${places.weekday.overall_win_rate} %` } : null,
    places.field ? { icon: 'location', text: `En ${places.field.label} ganas el ${places.field.win_rate} %`, sub: `${count(places.field.wins, 'victoria', 'victorias')} en ${count(places.field.matches, 'partido', 'partidos')}` } : null,
  ].filter(Boolean);
  if (moments.pending && !rows.length) return <Pending title="Tus momentos" pending={moments.pending} unit="goles con su hora" />;
  return (
    <Section title="Tus momentos" note={moments.pending ? keeper ? null : `Cuando lleves ${moments.pending.need} goles con su hora verás en qué parte del partido marcas más.` : `Según la hora real de ${moments.total} goles tuyos.`}>
      {moments.pending ? null : (
        <>
          <Text style={styles.strong}>{moments.best == null ? 'Marcas repartido durante el partido' : ['Sales enchufado: marcas más al principio', 'Marcas más a mitad de partido', 'Apareces cuando quema: marcas más al final'][moments.best]}</Text>
          <Bars thirds={moments.thirds} best={moments.best} />
        </>
      )}
      {rows.map((row) => (
        <View key={row.text} style={styles.place}>
          <Ionicons name={row.icon} size={20} color={PLUS.accent} />
          <View style={{ flex: 1 }}><Text style={styles.placeText}>{row.text}</Text><Text style={styles.text}>{row.sub}</Text></View>
        </View>
      ))}
    </Section>
  );
}

function Form({ data }) {
  if (data.pending) return <Pending title="Tu forma" pending={data.pending} unit="partidos" />;
  if (!data.items.length) return null;
  return (
    <Section title="Tu forma" note="Media por partido.">
      <View style={styles.formRow}>
        <Text style={[styles.formHead, { flex: 1.3 }]} />
        <Text style={styles.formHead}>Últimos {data.recent}</Text>
        <Text style={styles.formHead}>Antes</Text>
        {data.peers ? <Text style={styles.formHead}>Otros {PEERS[data.peers.position] || 'jugadores'}</Text> : null}
      </View>
      {data.items.map((item) => (
        <View key={item.key} style={styles.formRow}>
          <Text style={[styles.formLabel, { flex: 1.3 }]}>{FORM_LABELS[item.key]}</Text>
          <View style={styles.formNow}>
            <Text style={styles.formValue}>{decimal(item.recent)}</Text>
            {item.recent !== item.before ? <Ionicons name={item.recent > item.before ? 'arrow-up' : 'arrow-down'} size={15} color={item.recent > item.before ? '#5fd39a' : PLUS.muted} accessibilityLabel={item.recent > item.before ? 'Mejor que antes' : 'Peor que antes'} /> : null}
          </View>
          <Text style={styles.formOther}>{decimal(item.before)}</Text>
          {data.peers ? <Text style={styles.formOther}>{decimal(item.peers)}</Text> : null}
        </View>
      ))}
    </Section>
  );
}

export default function PlayerReport({ report, month, onMonth, onOpenMatch, onOpenPlayer }) {
  if (!report.matches) return <Section title="Tu informe empieza en tu primer partido"><Text style={styles.text}>Juega, y cuando se publique el acta verás aquí tus primeros datos.</Text></Section>;
  const { keeper } = report;
  const months = report.months || [];
  const index = Math.max(0, months.findIndex((item) => item.month === month));
  return (
    <View style={{ gap: 14 }}>
      {months[index] ? <Month data={months[index]} onPrev={months[index + 1] ? () => onMonth(months[index + 1].month) : null} onNext={index > 0 ? () => onMonth(months[index - 1].month) : null} onOpenMatch={onOpenMatch} /> : null}
      <Text style={styles.season}>Toda tu temporada</Text>
      {keeper ? <Keeper data={keeper} onOpenPlayer={onOpenPlayer} /> : null}
      {keeper && report.decisive.pending ? null : <Decisive data={report.decisive} />}
      <Links links={report.links || []} onOpenPlayer={onOpenPlayer} />
      {keeper && report.moments.pending && !report.places?.weekday && !report.places?.field ? null : <Moments moments={report.moments} places={report.places} keeper={Boolean(keeper)} />}
      <Form data={report.form} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderRadius: 20, padding: 18, overflow: 'hidden' },
  month: { borderWidth: 1, borderColor: PLUS.line },
  title: { color: '#fff', fontSize: 18, fontWeight: '900', marginBottom: 12 },
  season: { color: '#fff', fontSize: 22, fontWeight: '900', marginTop: 12 },
  text: { color: PLUS.muted, fontSize: 14, lineHeight: 20 },
  strong: { color: '#fff', fontSize: 15, fontWeight: '800', lineHeight: 21, marginTop: 10 },
  note: { color: PLUS.muted, fontSize: 12, lineHeight: 17, marginTop: 14 },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.10)', marginTop: 14, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: PLUS.accent },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { color: '#fff', fontSize: 22, fontWeight: '900' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.2 },
  tiles: { flexDirection: 'row', marginTop: 14, gap: 6 },
  tile: { flex: 1, alignItems: 'center' },
  tileValue: { color: PLUS.bright, fontSize: 34, fontWeight: '900' },
  tileLabel: { color: '#fff', fontSize: 13, fontWeight: '700' },
  tileDiff: { color: PLUS.muted, fontSize: 11, textAlign: 'center', marginTop: 3 },
  record: { color: PLUS.muted, fontSize: 14, textAlign: 'center', marginTop: 18 },
  best: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, backgroundColor: PLUS.wash, padding: 14, marginTop: 16 },
  bestTitle: { color: '#fff', fontSize: 15, fontWeight: '900', marginBottom: 2 },
  share: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: PLUS.accent, marginTop: 16 },
  shareText: { color: PLUS.ink, fontSize: 16, fontWeight: '900' },
  keeperValue: { color: PLUS.bright, fontSize: 30, fontWeight: '900' },
  keeperLabel: { color: PLUS.muted, fontSize: 13, lineHeight: 17, textAlign: 'center', marginTop: 2 },
  state: { marginTop: 16 },
  stateTop: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  stateRate: { flex: 1, color: PLUS.bright, fontSize: 20, fontWeight: '900', textAlign: 'right' },
  bigRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  big: { color: PLUS.bright, fontSize: 52, fontWeight: '900' },
  bigText: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700', lineHeight: 22 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62 },
  linkName: { color: '#fff', fontSize: 16, fontWeight: '900' },
  linkTotal: { color: PLUS.bright, fontSize: 26, fontWeight: '900' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 14 },
  barCol: { flex: 1, alignItems: 'center' },
  barValue: { color: '#fff', fontSize: 16, fontWeight: '900', marginBottom: 6 },
  bar: { alignSelf: 'stretch', borderRadius: 8, backgroundColor: 'rgba(205,191,232,0.28)' },
  barBest: { backgroundColor: PLUS.accent },
  barLabel: { color: PLUS.muted, fontSize: 12, fontWeight: '700', marginTop: 7 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  placeText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  formRow: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: 8 },
  formHead: { flex: 1, color: PLUS.muted, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  formLabel: { color: '#fff', fontSize: 15, fontWeight: '800' },
  formNow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  formValue: { color: PLUS.bright, fontSize: 22, fontWeight: '900' },
  formOther: { flex: 1, color: PLUS.muted, fontSize: 16, fontWeight: '700', textAlign: 'center' },
});
