import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Card, Chips, Crest, Divider, L, LeagueScreen, PageTitle, pressedFx, Section, Segmented, SponsorSlot, withLiveLeague } from '../../components/leagues/LeagueUI';
import { BarChart, CHART, DivergingRow, LineChart, Ring, SplitBar } from '../../components/leagues/LeagueCharts';
import LeaguePlayerAvatar from '../../components/leagues/LeaguePlayerAvatar';
import { getPlayer, getTeam, leagueOfTeam, SANCTION_RULES, YELLOW_LIMIT } from '../../data/leaguePreviewData';
import { DEMO_PLAYER_ID, useTeamProfiles } from '../../data/leagueTeamProfiles';
import LeagueFifaCard from '../../components/leagues/LeagueFifaCard';
import { topCards } from '../../data/leaguePlayerCard';

const VIEWS = [['overview', 'Resumen'], ['players', 'Jugadores'], ['teams', 'Equipos'], ['discipline', 'Sanciones']];
const PLAYER_TABS = [['cards', 'Cartas'], ['goals', 'Goles'], ['assists', 'Asistencias'], ['mvps', 'MVP'], ['goalkeepers', 'Porteros']];
const UNIT = { goals: 'goles', assists: 'asist.', mvps: 'MVP', goalkeepers: 'P0' };

function LeagueStatsScreen({ navigation, league }) {
  useTeamProfiles();
  const [view, setView] = useState('overview');
  const openTeam = (teamId) => navigation.navigate('LeagueTeam', { teamId });
  const openPlayer = (playerId) => navigation.navigate('LeaguePlayer', { playerId });

  return (
    <LeagueScreen>
      <PageTitle title="Estadísticas" subtitle={`Datos oficiales de ${league.name} tras ${league.playedRounds} jornadas.`} />
      <Segmented options={VIEWS} value={view} onChange={setView} style={styles.segmented} />
      {view === 'overview' && <Overview league={league} onTeam={openTeam} />}
      {view === 'players' && <Players league={league} onPlayer={openPlayer} />}
      {view === 'teams' && <Teams league={league} onTeam={openTeam} />}
      {view === 'discipline' && <Discipline league={league} onPlayer={openPlayer} />}
    </LeagueScreen>
  );
}

export default withLiveLeague(LeagueStatsScreen);

function Overview({ league, onTeam }) {
  const { seasonTotals, results, standings, pointsByRound, goalsByRound, goalMinutes, playedRounds } = league;
  const me = getPlayer(DEMO_PLAYER_ID);
  const myTeamId = leagueOfTeam(me.teamId).id === league.id ? me.teamId : null;
  const leaderId = standings[0].teamId;
  const [focusId, setFocusId] = useState(myTeamId || standings[1].teamId);
  const focus = league.teams.some((team) => team.id === focusId) ? focusId : standings[1].teamId;
  const homeWinRate = Math.round((results.home / seasonTotals.matches) * 100);

  const series = league.teams.map((team) => ({
    id: team.id,
    label: getTeam(team.id).name,
    values: [0, ...pointsByRound[team.id]],
    color: team.id === focus ? CHART.a : team.id === leaderId ? CHART.b : null,
  }));

  return (
    <>
      <View style={styles.kpis}>
        <Kpi icon="football-outline" value={seasonTotals.goals} label="Goles" hint={`${(seasonTotals.goals / seasonTotals.matches).toFixed(1)} por partido`} />
        <Kpi icon="home-outline" value={`${homeWinRate}%`} label="Ganan en casa" hint={`${results.home} de ${seasonTotals.matches} partidos`} />
      </View>
      <View style={styles.kpis}>
        <Kpi icon="calendar-outline" value={seasonTotals.matches} label="Partidos" hint={`${playedRounds} jornadas jugadas`} />
        <Kpi icon="albums-outline" value={seasonTotals.yellows} label="Amarillas" hint={`${(seasonTotals.yellows / seasonTotals.matches).toFixed(1)} por partido`} />
      </View>

      <Section title="Carrera por el título" style={styles.firstSection}>
        <Card>
          <LineChart series={series} xLabels={['Inicio', ...goalsByRound.map((item) => `J${item.round}`)]} yMax={Math.max(3, ...Object.values(pointsByRound).map((values) => values[values.length - 1]))} />
          <View style={styles.lineLegend}>
            <LegendDot color={CHART.a} label={getTeam(focus).name} />
            {focus !== leaderId && <LegendDot color={CHART.b} label={`${getTeam(leaderId).name} (líder)`} />}
            <LegendDot color={CHART.context} label="Resto" />
          </View>
          <Text style={styles.pickLabel}>Comparar con el líder</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.teamPicker}>
            {standings.map((row) => (
              <Pressable key={row.teamId} onPress={() => setFocusId(row.teamId)} onLongPress={() => onTeam(row.teamId)} style={[styles.teamPick, row.teamId === focus && styles.teamPickActive]}>
                <Crest teamId={row.teamId} size={26} />
              </Pressable>
            ))}
          </ScrollView>
        </Card>
      </Section>

      <Section title="Goles por jornada">
        <Card>
          <BarChart data={goalsByRound.map((item) => ({ label: `J${item.round}`, value: item.goals }))} unit="goles" averageLabel="Media por jornada" />
        </Card>
      </Section>

      <Section title="¿Cuándo caen los goles?">
        <Card>
          <BarChart data={goalMinutes.map((item) => ({ label: item.label, value: item.goals }))} unit="goles" averageLabel="Media por tramo" />
          <Text style={styles.chartNote}>Goles por tramos de 10 minutos en partidos de 50.</Text>
        </Card>
      </Section>

      <Section title="Resultados">
        <Card>
          <SplitBar segments={[
            { label: 'Gana el local', value: results.home, color: CHART.a },
            { label: 'Empate', value: results.draw, color: CHART.neutral },
            { label: 'Gana el visitante', value: results.away, color: CHART.b },
          ]} />
        </Card>
      </Section>
    </>
  );
}

function Players({ league, onPlayer }) {
  const [tab, setTab] = useState('cards');
  const rows = tab === 'cards' ? [] : league.rankings[tab].slice(0, 10);
  const podium = rows.slice(0, 3);
  const rest = rows.slice(3);
  const top = Math.max(1, rows[0]?.value || 1);
  const keeper = tab === 'goalkeepers';

  if (tab === 'cards') {
    return (
      <>
        <Chips options={PLAYER_TABS} value={tab} onChange={setTab} />
        <CardsGrid league={league} onPlayer={onPlayer} />
      </>
    );
  }

  return (
    <>
      <Chips options={PLAYER_TABS} value={tab} onChange={setTab} />
      {tab === 'mvps' && <View style={{ marginTop: 12 }}><SponsorSlot label="Premio MVP presentado por" compact /></View>}
      <View style={styles.podium}>
        {[podium[1], podium[0], podium[2]].map((row, slot) => {
          if (!row) return <View key={slot} style={{ flex: 1 }} />;
          const place = slot === 1 ? 1 : slot === 0 ? 2 : 3;
          return (
            <Pressable key={row.player.id} onPress={() => onPlayer(row.player.id)} style={({ pressed }) => [styles.podiumSlot, pressed && pressedFx]}>
              <LeaguePlayerAvatar name={row.player.name} playerId={row.player.id} size={place === 1 ? 62 : 50} featured={place === 1} />
              <Text numberOfLines={1} style={styles.podiumName}>{row.player.name.split(' ')[0]}</Text>
              <View style={styles.podiumTeam}><Crest teamId={row.player.teamId} size={14} /><Text style={styles.podiumTeamText}>{getTeam(row.player.teamId).short}</Text></View>
              <LinearGradient
                colors={place === 1 ? ['#FF8A4C', '#E8500A'] : ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.05)']}
                style={[styles.step, { height: place === 1 ? 92 : place === 2 ? 70 : 54 }]}
              >
                <Text style={styles.stepValue}>{row.value}</Text>
                <Text style={styles.stepPlace}>{place}º</Text>
              </LinearGradient>
            </Pressable>
          );
        })}
      </View>
      <Card style={styles.list}>
        {rest.map((row, index) => (
          <View key={row.player.id}>
            {index > 0 && <Divider />}
            <Pressable onPress={() => onPlayer(row.player.id)} style={({ pressed }) => [styles.row, pressed && pressedFx]}>
              <Text style={styles.pos}>{index + 4}</Text>
              <LeaguePlayerAvatar name={row.player.name} playerId={row.player.id} size={32} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.name}>{row.player.name}</Text>
                <View style={styles.miniTrack}><View style={[styles.miniFill, { width: `${(row.value / top) * 100}%` }]} /></View>
              </View>
              <Text style={styles.value}>{row.value}</Text>
              {keeper && <Text style={styles.perMatch}>{row.perMatch.toFixed(1)} GE/P</Text>}
            </Pressable>
          </View>
        ))}
        {!rest.length && <Text style={styles.empty}>Aún no hay más jugadores en este ranking.</Text>}
      </Card>
      <Text style={styles.chartNote}>{keeper ? 'P0: porterías a cero · GE/P: goles encajados por partido.' : `Ranking por ${UNIT[tab]}. Toca un jugador para ver su ficha.`}</Text>
    </>
  );
}

// Las mejores cartas de la liga, dos por fila.
function CardsGrid({ league, onPlayer }) {
  const [width, setWidth] = useState(0);
  const rows = topCards(league, 10);
  const cardWidth = Math.floor((width - 12) / 2);
  return (
    <View style={styles.cards} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && rows.map(({ player }, index) => (
        <Pressable key={player.id} onPress={() => onPlayer(player.id)} style={({ pressed }) => [{ width: cardWidth, alignItems: 'center' }, pressed && pressedFx]}>
          <Text style={[styles.cardRank, index === 0 && { color: L.accentLight }]}>{index + 1}º</Text>
          <LeagueFifaCard playerId={player.id} width={cardWidth} showCity={false} />
        </Pressable>
      ))}
      <Text style={[styles.chartNote, { width: '100%' }]}>Misma carta que en EasyFutbol: la media sale de goles, asistencias, victorias, MVP y partidos jugados en la liga. Se necesitan 3 partidos para tener media.</Text>
    </View>
  );
}

const TEAM_METRICS = [
  ['accuracy', 'Precisión', (avg) => avg.accuracy, (value) => `${Math.round(value * 100)}%`, 'Tiros a puerta sobre el total'],
  ['possession', 'Posesión', (avg) => avg.possession, (value) => `${Math.round(value)}%`, 'Posesión media por partido'],
  ['shots', 'Tiros', (avg) => avg.shots, (value) => value.toFixed(1), 'Tiros por partido'],
  ['saves', 'Paradas', (avg) => avg.saves, (value) => value.toFixed(1), 'Paradas del portero por partido'],
  ['fairplay', 'Juego limpio', (avg) => avg.yellows, (value) => `${value} 🟨`, 'Menos tarjetas amarillas'],
];

function Teams({ league, onTeam }) {
  const [metric, setMetric] = useState('accuracy');
  const [key, label, read, format, hint] = TEAM_METRICS.find(([id]) => id === metric);
  const byDiff = [...league.standings].sort((a, b) => b.goalDiff - a.goalDiff);
  const maxGoals = Math.max(...league.standings.map((row) => Math.max(row.goalsFor, row.goalsAgainst)));
  const ranked = league.teams
    .map((team) => ({ teamId: team.id, value: read(league.teamAverages[team.id]) }))
    .sort((a, b) => (key === 'fairplay' ? a.value - b.value : b.value - a.value));
  const max = Math.max(...ranked.map((row) => row.value), 0.0001);

  return (
    <>
      <Section title="Ataque y defensa">
        <Card>
          <View style={styles.divLegend}>
            <LegendDot color={CHART.b} label="Goles en contra" />
            <LegendDot color={CHART.a} label="Goles a favor" />
          </View>
          {byDiff.map((row) => (
            <Pressable key={row.teamId} onPress={() => onTeam(row.teamId)}>
              <DivergingRow leftValue={row.goalsAgainst} rightValue={row.goalsFor} max={maxGoals}>
                <Crest teamId={row.teamId} size={22} />
                <Text style={styles.divShort}>{getTeam(row.teamId).short}</Text>
              </DivergingRow>
            </Pressable>
          ))}
          <Text style={styles.chartNote}>Ordenado por diferencia de goles.</Text>
        </Card>
      </Section>

      <Section title="Comparativa de equipos">
        <Chips options={TEAM_METRICS.map(([id, text]) => [id, text])} value={metric} onChange={setMetric} />
        <Card style={[styles.list, { marginTop: 12 }]}>
          <View style={styles.metricHead}>
            <Ring value={key === 'accuracy' ? ranked[0].value : key === 'possession' ? ranked[0].value / 100 : 1} label={format(ranked[0].value)} />
            <View style={{ flex: 1 }}>
              <Text style={styles.metricKicker}>{label.toUpperCase()} · LÍDER</Text>
              <Text style={styles.metricTeam}>{getTeam(ranked[0].teamId).name}</Text>
              <Text style={styles.metricHint}>{hint}</Text>
            </View>
          </View>
          {ranked.map((row, index) => (
            <View key={row.teamId}>
              <Divider />
              <Pressable onPress={() => onTeam(row.teamId)} style={({ pressed }) => [styles.row, pressed && pressedFx]}>
                <Text style={styles.pos}>{index + 1}</Text>
                <Crest teamId={row.teamId} size={26} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.name}>{getTeam(row.teamId).name}</Text>
                  <View style={styles.miniTrack}>
                    <View style={[styles.miniFill, { width: `${key === 'fairplay' ? ((max - row.value) / max) * 100 + 8 : (row.value / max) * 100}%`, opacity: index === 0 ? 1 : 0.6 }]} />
                  </View>
                </View>
                <Text style={styles.metricValue}>{format(row.value)}</Text>
              </Pressable>
            </View>
          ))}
        </Card>
      </Section>
    </>
  );
}

function Discipline({ league, onPlayer }) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const { discipline, nextRound, warned } = league;
  const out = league.suspendedIn(nextRound);
  const carded = league.players
    .map((player) => ({ player, ...discipline[player.id] }))
    .filter((row) => row.yellows || row.reds)
    .sort((a, b) => b.reds * 3 + b.yellows - (a.reds * 3 + a.yellows))
    .slice(0, 10);

  return (
    <>
      <View style={styles.kpis}>
        <Kpi icon="ban-outline" value={out.length} label="Bajas" hint={`Jornada ${nextRound}`} />
        <Kpi icon="warning-outline" value={warned.length} label="Apercibidos" hint={`A 1 amarilla de sanción`} />
      </View>

      <Section title={`Sancionados · Jornada ${nextRound}`} style={styles.firstSection}>
        {out.length ? (
          <Card style={styles.list}>
            {out.map((player, index) => {
              const suspension = discipline[player.id].suspensions.find((item) => item.round === nextRound);
              return (
                <View key={player.id}>
                  {index > 0 && <Divider />}
                  <Pressable onPress={() => onPlayer(player.id)} style={({ pressed }) => [styles.row, pressed && pressedFx]}>
                    <LeaguePlayerAvatar name={player.name} playerId={player.id} size={36} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{player.name}</Text>
                      <Text style={styles.sanctionMeta}>{getTeam(player.teamId).name} · {suspension.reason === 'red' ? `Roja directa en la J${suspension.round - 1}` : `${YELLOW_LIMIT}ª amarilla en la J${suspension.round - 1}`}</Text>
                    </View>
                    <View style={styles.banTag}>
                      <View style={[styles.cardIcon, suspension.reason === 'red' && styles.cardRed]} />
                      <Text style={styles.banText}>1 partido</Text>
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </Card>
        ) : <Text style={styles.chartNote}>Nadie cumple sanción en la próxima jornada.</Text>}
      </Section>

      {warned.length > 0 && (
        <Section title="Apercibidos">
          <Card style={styles.list}>
            {warned.map((player, index) => (
              <View key={player.id}>
                {index > 0 && <Divider />}
                <Pressable onPress={() => onPlayer(player.id)} style={({ pressed }) => [styles.row, pressed && pressedFx]}>
                  <Crest teamId={player.teamId} size={26} />
                  <Text style={[styles.name, { flex: 1 }]}>{player.name}</Text>
                  <View style={styles.cycle}>
                    {Array.from({ length: YELLOW_LIMIT }).map((_, i) => (
                      <View key={i} style={[styles.cycleCard, i < discipline[player.id].cycle && styles.cycleOn]} />
                    ))}
                  </View>
                </Pressable>
              </View>
            ))}
          </Card>
          <Text style={styles.chartNote}>Una amarilla más en el próximo partido supone sanción.</Text>
        </Section>
      )}

      <Section title="Tarjetas">
        <Card style={styles.list}>
          {carded.map((row, index) => (
            <View key={row.player.id}>
              {index > 0 && <Divider />}
              <Pressable onPress={() => onPlayer(row.player.id)} style={({ pressed }) => [styles.row, pressed && pressedFx]}>
                <Text style={styles.pos}>{index + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.name}>{row.player.name}</Text>
                  <Text style={styles.sanctionMeta}>{getTeam(row.player.teamId).name}</Text>
                </View>
                <View style={styles.cardsCount}><View style={styles.cardIcon} /><Text style={styles.cardsText}>{row.yellows}</Text></View>
                <View style={styles.cardsCount}><View style={[styles.cardIcon, styles.cardRed]} /><Text style={styles.cardsText}>{row.reds}</Text></View>
              </Pressable>
            </View>
          ))}
        </Card>
      </Section>

      <Pressable onPress={() => setRulesOpen(!rulesOpen)} style={styles.rulesHead}>
        <Ionicons name="document-text-outline" size={16} color={L.soft} />
        <Text style={styles.rulesTitle}>Reglamento disciplinario</Text>
        <Ionicons name={rulesOpen ? 'chevron-up' : 'chevron-down'} size={16} color={L.muted} />
      </Pressable>
      {rulesOpen && (
        <Card style={styles.rules}>
          {SANCTION_RULES.map((rule, index) => (
            <View key={rule} style={styles.rule}>
              <Text style={styles.ruleNumber}>{index + 1}</Text>
              <Text style={styles.ruleText}>{rule}</Text>
            </View>
          ))}
        </Card>
      )}
    </>
  );
}

function Kpi({ icon, value, label, hint }) {
  return (
    <View style={styles.kpi}>
      <View style={styles.kpiIcon}><Ionicons name={icon} size={15} color={L.accentLight} /></View>
      <Text style={styles.kpiValue}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiHint}>{hint}</Text>
    </View>
  );
}

function LegendDot({ color, label }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, { backgroundColor: color }]} />
      <Text style={styles.legendText} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18, marginTop: 16 },
  cardRank: { color: L.muted, fontSize: 12, fontWeight: '900', marginBottom: 6 },
  segmented: { marginBottom: 16 },
  firstSection: { marginTop: 18 },
  kpis: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  kpi: { flex: 1, padding: 14, borderRadius: 20, backgroundColor: L.surface, borderWidth: 1, borderColor: L.line, borderTopColor: L.highlight },
  kpiIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: L.accentSoft, marginBottom: 10 },
  kpiValue: { color: L.text, fontSize: 28, fontWeight: '900', letterSpacing: -0.8 },
  kpiLabel: { color: L.soft, fontSize: 13, fontWeight: '700', marginTop: 1 },
  kpiHint: { color: L.subtle, fontSize: 11, marginTop: 3 },
  lineLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  legendSwatch: { width: 12, height: 4, borderRadius: 2 },
  legendText: { color: L.soft, fontSize: 12, fontWeight: '600' },
  pickLabel: { color: L.subtle, fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginTop: 14, marginBottom: 8, textTransform: 'uppercase' },
  teamPicker: { gap: 8 },
  teamPick: { padding: 4, borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  teamPickActive: { borderColor: CHART.a },
  chartNote: { color: L.subtle, fontSize: 11, marginTop: 8 },

  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 18, marginBottom: 12 },
  podiumSlot: { flex: 1, alignItems: 'center' },
  podiumName: { color: L.text, fontSize: 13, fontWeight: '800', marginTop: 6, maxWidth: '100%' },
  podiumTeam: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, marginBottom: 8 },
  podiumTeamText: { color: L.muted, fontSize: 10, fontWeight: '700' },
  step: { width: '100%', alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  stepValue: { color: L.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.6 },
  stepPlace: { color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '800' },

  list: { paddingVertical: 2, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 },
  pos: { width: 18, color: L.muted, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  name: { color: L.text, fontSize: 14, fontWeight: '700' },
  value: { color: L.text, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'], minWidth: 24, textAlign: 'right' },
  perMatch: { color: L.muted, fontSize: 11, fontWeight: '700' },
  miniTrack: { height: 5, borderRadius: 3, marginTop: 6, backgroundColor: 'rgba(255,255,255,0.06)', overflow: 'hidden' },
  miniFill: { height: '100%', borderRadius: 3, backgroundColor: CHART.a },
  empty: { color: L.muted, fontSize: 13, paddingVertical: 14 },

  divLegend: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, paddingLeft: 64 },
  divShort: { color: L.soft, fontSize: 11, fontWeight: '800' },
  metricHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  metricKicker: { color: L.accentLight, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  metricTeam: { color: L.text, fontSize: 16, fontWeight: '800', marginTop: 2 },
  metricHint: { color: L.muted, fontSize: 12, marginTop: 2 },
  sanctionMeta: { color: L.muted, fontSize: 12, marginTop: 1 },
  banTag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(248,113,113,0.12)' },
  banText: { color: L.loss, fontSize: 12, fontWeight: '800' },
  cardIcon: { width: 9, height: 12, borderRadius: 2, backgroundColor: '#FACC15' },
  cardRed: { backgroundColor: '#EF4444' },
  cycle: { flexDirection: 'row', gap: 4 },
  cycleCard: { width: 11, height: 15, borderRadius: 2, borderWidth: 1, borderColor: 'rgba(250,204,21,0.4)' },
  cycleOn: { backgroundColor: '#FACC15', borderColor: '#FACC15' },
  cardsCount: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 34 },
  cardsText: { color: L.text, fontSize: 14, fontWeight: '800' },
  rulesHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  rulesTitle: { flex: 1, color: L.text, fontSize: 14, fontWeight: '800' },
  rules: { gap: 10 },
  rule: { flexDirection: 'row', gap: 10 },
  ruleNumber: { width: 16, color: L.accentLight, fontSize: 12, fontWeight: '900' },
  ruleText: { flex: 1, color: L.soft, fontSize: 12, lineHeight: 18 },
  metricValue: { color: L.text, fontSize: 14, fontWeight: '800', minWidth: 52, textAlign: 'right' },
});
