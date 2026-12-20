// Cara a cara con otro jugador: el duelo cuando sois rivales, cómo os va
// juntos y los últimos partidos en los que coincidisteis.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';
import { SocialAvatar } from './SocialComponents';

const RESULT = {
  win: { letter: 'V', color: '#2fa35c' },
  draw: { letter: 'E', color: '#6b6e76' },
  loss: { letter: 'D', color: '#c8423f' },
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const shortDate = (value) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(value)).replace('.', '');

/** Frase del duelo, según quién va por delante. */
export function duelLine({ my_wins: mine, their_wins: theirs, matches }, name) {
  if (!matches) return null;
  if (mine === theirs) return 'Duelo igualado: el próximo desempata';
  const gap = Math.abs(mine - theirs);
  return mine > theirs ? `Vas ganando el duelo por ${gap}` : `${name} va ganando el duelo por ${gap}`;
}

// fallback: lo que se enseña si el servidor todavía no sabe calcular el cara a cara.
export default function HeadToHeadCard({ userId, accent = '#ff5a00', isFriend = false, navigation, fallback = null }) {
  const [state, setState] = useState({ status: 'loading', data: null });

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading', data: null });
    api.get(`/social/users/${userId}/head-to-head`)
      .then((res) => { if (!cancelled) setState(res.data?.data?.rivals ? { status: 'ready', data: res.data.data } : { status: 'error', data: null }); })
      .catch(() => { if (!cancelled) setState({ status: 'error', data: null }); });
    return () => { cancelled = true; };
  }, [userId]);

  const { status, data } = state;
  if (status === 'error') return fallback;
  if (status === 'loading' || (!data.matches && !isFriend)) return null;

  const name = (data.them?.name || 'Jugador').split(' ')[0];
  const { rivals, teammates, goals, assists, links } = data;
  const line = duelLine(rivals, name);
  const bar = [[rivals.my_wins, accent], [rivals.draws, '#4a4c53'], [rivals.their_wins, '#e6e8ec']].filter(([value]) => value > 0);

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="flash-outline" size={18} color={accent} />
        <Text style={[styles.title, { color: accent }]}>CARA A CARA</Text>
        {data.matches ? <Text style={styles.total}>{plural(data.matches, 'partido', 'partidos')}</Text> : null}
      </View>

      {!data.matches ? <Text style={styles.empty}>Todavía no habéis coincidido en ningún partido.</Text> : (
        <>
          <View style={styles.duel}>
            <View style={styles.person}>
              <View style={[styles.ring, { borderColor: accent }]}><SocialAvatar uri={data.me?.avatar_url} name={data.me?.name} size={58} /></View>
              <Text style={styles.personName}>Tú</Text>
            </View>
            <View style={styles.scoreBox} accessible accessibilityLabel={rivals.matches ? `Como rivales: tú ${rivals.my_wins}, ${name} ${rivals.their_wins}, empates ${rivals.draws}` : 'Aún no habéis jugado como rivales'}>
              {rivals.matches ? (
                <>
                  <View style={styles.scoreRow}>
                    <Text style={[styles.score, rivals.my_wins < rivals.their_wins && styles.scoreBehind]}>{rivals.my_wins}</Text>
                    <Text style={styles.dash}>–</Text>
                    <Text style={[styles.score, rivals.their_wins < rivals.my_wins && styles.scoreBehind]}>{rivals.their_wins}</Text>
                  </View>
                  <Text style={styles.draws}>{rivals.draws ? plural(rivals.draws, 'empate', 'empates') : 'como rivales'}</Text>
                </>
              ) : <Text style={styles.noDuel}>Aún no habéis sido rivales</Text>}
            </View>
            <View style={styles.person}>
              <View style={[styles.ring, { borderColor: '#e6e8ec' }]}><SocialAvatar uri={data.them?.avatar_url} name={data.them?.name} size={58} /></View>
              <Text style={styles.personName} numberOfLines={1}>{name}</Text>
            </View>
          </View>

          {bar.length ? <View style={styles.bar}>{bar.map(([value, color]) => <View key={color} style={{ flex: value, backgroundColor: color }} />)}</View> : null}
          {line ? <Text style={styles.line}>{line}</Text> : null}

          {teammates.matches ? (
            <View style={styles.together}>
              <Ionicons name="people" size={20} color={accent} />
              <View style={styles.flex}>
                <Text style={styles.togetherTitle}>{teammates.win_rate === null ? 'En el mismo equipo' : `Juntos ganáis el ${teammates.win_rate}%`}</Text>
                <Text style={styles.togetherText}>{plural(teammates.matches, 'partido', 'partidos')} en el mismo equipo · {teammates.wins}V {teammates.draws}E {teammates.losses}D</Text>
              </View>
            </View>
          ) : null}

          {goals || assists ? (
            <View style={styles.compare}>
              <Text style={styles.compareHint}>EN VUESTROS PARTIDOS</Text>
              {goals ? <Versus label="Goles" mine={goals.mine} theirs={goals.theirs} /> : null}
              {assists ? <Versus label="Asistencias" mine={assists.mine} theirs={assists.theirs} /> : null}
            </View>
          ) : null}
          {links && (links.to_me > 0 || links.from_me > 0) ? (
            <Text style={styles.links}>
              {[links.to_me > 0 ? `Te ha dado ${plural(links.to_me, 'gol', 'goles')}` : null, links.from_me > 0 ? `Le has dado ${plural(links.from_me, 'gol', 'goles')}` : null].filter(Boolean).join(' · ')}
            </Text>
          ) : null}

          <View style={styles.last}>
            {data.last_matches.map((match) => {
              const result = RESULT[match.result] || { letter: '·', color: '#3a3b40' };
              const relation = match.relation === 'rival' ? 'Rivales' : match.relation === 'teammate' ? 'Juntos' : '—';
              return (
                <TouchableOpacity key={match.match_id} style={styles.lastItem} onPress={() => navigation.navigate('Match', { matchId: match.match_id })} accessibilityRole="button" accessibilityLabel={`${match.title || 'Partido'}, ${relation}, ${shortDate(match.starts_at)}`}>
                  <View style={[styles.dot, { backgroundColor: result.color }]}><Text style={styles.dotText}>{result.letter}</Text></View>
                  <Text style={styles.lastRelation}>{relation}</Text>
                  <Text style={styles.lastDate}>{shortDate(match.starts_at)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

function Versus({ label, mine, theirs }) {
  return (
    <View style={styles.versus}>
      <Text style={[styles.versusValue, mine < theirs && styles.scoreBehind]}>{mine}</Text>
      <Text style={styles.versusLabel}>{label}</Text>
      <Text style={[styles.versusValue, styles.right, theirs < mine && styles.scoreBehind]}>{theirs}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 19, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: '#29292d', marginBottom: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontWeight: '900', letterSpacing: 1.3, fontSize: 11, flex: 1 },
  total: { color: '#a5a8ae', fontSize: 12, fontWeight: '700' },
  empty: { color: '#a5a8ae', fontSize: 13, marginTop: 14 },
  duel: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  person: { width: 82, alignItems: 'center' },
  ring: { borderWidth: 2.5, borderRadius: 999, padding: 3 },
  personName: { color: '#fff', fontSize: 13, fontWeight: '800', marginTop: 7 },
  scoreBox: { flex: 1, alignItems: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  score: { color: '#fff', fontSize: 46, lineHeight: 52, fontWeight: '900', fontVariant: ['tabular-nums'] },
  scoreBehind: { color: '#7d8087' },
  dash: { color: '#5a5c63', fontSize: 30, fontWeight: '800' },
  draws: { color: '#a5a8ae', fontSize: 12, fontWeight: '700', marginTop: 2 },
  noDuel: { color: '#a5a8ae', fontSize: 13, fontWeight: '700', textAlign: 'center', paddingHorizontal: 8 },
  bar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2, marginTop: 16 },
  line: { color: '#fff', fontSize: 14, fontWeight: '800', textAlign: 'center', marginTop: 12 },
  together: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1f2024', borderRadius: 16, padding: 14, marginTop: 16 },
  flex: { flex: 1 },
  togetherTitle: { color: '#fff', fontSize: 15, fontWeight: '900' },
  togetherText: { color: '#a5a8ae', fontSize: 12, fontWeight: '600', marginTop: 2 },
  compare: { marginTop: 16 },
  compareHint: { color: '#8d9097', fontSize: 10, fontWeight: '800', letterSpacing: 0.8, textAlign: 'center' },
  versus: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  versusValue: { color: '#fff', fontSize: 20, fontWeight: '900', width: 70 },
  versusLabel: { color: '#c9cbd0', fontSize: 13, fontWeight: '700', flex: 1, textAlign: 'center' },
  right: { textAlign: 'right' },
  links: { color: '#c9cbd0', fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 6 },
  last: { flexDirection: 'row', marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#29292c' },
  lastItem: { width: '20%', alignItems: 'center' },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  lastRelation: { color: '#d6d7db', fontSize: 11, fontWeight: '800', marginTop: 6 },
  lastDate: { color: '#8d9097', fontSize: 10, fontWeight: '600', marginTop: 1 },
});
