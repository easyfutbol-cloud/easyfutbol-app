import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Card, Crest, Divider, L, LeagueScreen, pressedFx, Section, Stat } from '../../components/leagues/LeagueUI';
import LeaguePlayerAvatar from '../../components/leagues/LeaguePlayerAvatar';
import ProfileRequestPanel from '../../components/leagues/ProfileRequestPanel';
import LeagueFifaCard, { LeagueCardShareModal } from '../../components/leagues/LeagueFifaCard';
import { leagueCardOf } from '../../data/leaguePlayerCard';
import { disciplineOf, getPlayer, getTeam, leagueOfTeam, playerStats, suspensionFor, YELLOW_LIMIT } from '../../data/leaguePreviewData';
import { DEMO_CAPTAIN_TEAM_ID, DEMO_PLAYER_ID, useTeamProfiles } from '../../data/leagueTeamProfiles';
import { InterestSheet } from '../../components/leagues/TransferParts';
import { activeInterest, canSign, isListed, transferOf, useTransfers } from '../../data/leagueTransfers';

export const POSITION_NAMES = { POR: 'Portero', DEF: 'Defensa', MED: 'Centrocampista', DEL: 'Delantero' };

export default function LeaguePlayerScreen({ route, navigation }) {
  useTeamProfiles();
  const player = getPlayer(route.params?.playerId) || getPlayer(DEMO_PLAYER_ID);
  const team = getTeam(player.teamId);
  const stats = playerStats[player.id];
  const keeper = player.position === 'POR';
  const isMe = player.id === DEMO_PLAYER_ID;
  const appearances = playerMatches(player);
  const hasAbout = player.bio || player.foot || player.instagram;
  const league = leagueOfTeam(player.teamId);
  const discipline = disciplineOf(player.id);
  const suspension = suspensionFor(player.id, league.nextRound);
  const warned = !suspension && discipline.cycle === YELLOW_LIMIT - 1;
  const card = leagueCardOf(player.id);
  const [sharing, setSharing] = useState(false);
  const [interestOpen, setInterestOpen] = useState(false);
  useTransfers();
  const listed = isListed(player.id);
  const transfer = transferOf(player.id);
  const myLeague = leagueOfTeam(DEMO_CAPTAIN_TEAM_ID).id === league.id;
  const canAsk = myLeague && player.teamId !== DEMO_CAPTAIN_TEAM_ID && !transfer;
  const sentInterest = canAsk && activeInterest(DEMO_CAPTAIN_TEAM_ID, player.id);

  return (
    <LeagueScreen tint={team.color} onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('LeagueTeam', { teamId: team.id }))} backLabel="Atrás">
      <View style={styles.hero}>
        <LinearGradient colors={[`${team.color}55`, `${team.color}14`, L.surface]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={StyleSheet.absoluteFill} />
        <Text style={[styles.bigNumber, { color: `${team.color}33` }]}>{player.number}</Text>
        <LeaguePlayerAvatar name={player.name} playerId={player.id} size={92} featured />
        <Text style={styles.name}>{player.name}</Text>
        {!!player.nickname && <Text style={styles.nickname}>“{player.nickname}”</Text>}
        <View style={styles.tags}>
          <Tag text={`#${player.number}`} />
          <Tag text={POSITION_NAMES[player.position]} />
          {player.captain && <Tag text="Capitán" accent />}
          {listed && !transfer && <Tag text="Abierto a ofertas" />}
        </View>
        <Pressable onPress={() => navigation.navigate('LeagueTeam', { teamId: team.id })} style={styles.team}>
          <Crest teamId={team.id} size={22} />
          <Text style={styles.teamName}>{team.name}</Text>
          <Ionicons name="chevron-forward" size={14} color={L.muted} />
        </Pressable>
      </View>

      {transfer && (
        <View style={[styles.discipline, styles.transfer]}>
          <Ionicons name="swap-horizontal" size={18} color="#60A5FA" />
          <View style={{ flex: 1 }}>
            <Text style={[styles.disciplineTitle, { color: '#60A5FA' }]}>Fichado por {getTeam(transfer.fromTeamId).name}</Text>
            <Text style={styles.disciplineText}>Traspaso oficial: juega con su nuevo equipo desde la jornada {transfer.decision?.round}.</Text>
          </View>
        </View>
      )}

      {canAsk && (
        sentInterest ? (
          <Pressable onPress={() => navigation.navigate('LeagueMarket', { view: 'mine' })} style={({ pressed }) => [styles.interestSent, pressed && pressedFx]}>
            <Ionicons name="checkmark-circle" size={16} color={L.win} />
            <Text style={styles.interestSentText}>Tu equipo ya ha mostrado interés · ver estado</Text>
          </Pressable>
        ) : (
          <Pressable disabled={!canSign(DEMO_CAPTAIN_TEAM_ID)} onPress={() => setInterestOpen(true)} style={({ pressed }) => [styles.interestButton, !canSign(DEMO_CAPTAIN_TEAM_ID) && { opacity: 0.4 }, pressed && pressedFx]}>
            <Ionicons name="hand-right-outline" size={16} color="#fff" />
            <Text style={styles.interestText}>Mostrar interés</Text>
          </Pressable>
        )
      )}

      {(suspension || warned) && (
        <View style={[styles.discipline, suspension ? styles.disciplineOut : styles.disciplineWarn]}>
          <View style={[styles.cardIcon, suspension?.reason === 'red' && styles.cardRed]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.disciplineTitle, { color: suspension ? L.loss : L.gold }]}>
              {suspension ? `Sancionado para la jornada ${suspension.round}` : 'Apercibido'}
            </Text>
            <Text style={styles.disciplineText}>
              {suspension
                ? (suspension.reason === 'red' ? `Roja directa en la jornada ${suspension.round - 1}.` : `${YELLOW_LIMIT}ª amarilla en la jornada ${suspension.round - 1}.`)
                : `Lleva ${discipline.cycle} amarillas: con una más se pierde el siguiente partido.`}
            </Text>
          </View>
        </View>
      )}

      {isMe && (
        <ProfileRequestPanel
          kind="player"
          targetId={player.id}
          icon="person-circle-outline"
          title="Tu perfil de jugador"
          subtitle="Así te ven el resto de equipos de la liga."
          editLabel="Editar mi perfil"
          onEdit={() => navigation.navigate('LeaguePlayerEdit', { playerId: player.id })}
          onReview={() => navigation.navigate('LeagueTeamRequests')}
        />
      )}

      <View style={styles.stats}>
        <Stat value={stats.played} label="Partidos" />
        {keeper ? (
          <>
            <Stat value={stats.cleanSheets} label="Port. a cero" />
            <Stat value={stats.played ? (stats.conceded / stats.played).toFixed(1) : '0'} label="GE/partido" />
          </>
        ) : (
          <>
            <Stat value={stats.goals} label="Goles" />
            <Stat value={stats.assists} label="Asist." />
          </>
        )}
        <Stat value={stats.mvps} label="MVP" accent={stats.mvps > 0} />
      </View>
      <View style={styles.cardsRow}>
        <View style={styles.cardsItem}><View style={styles.cardIcon} /><Text style={styles.cardsText}>{discipline.yellows} amarillas</Text></View>
        <View style={styles.cardsItem}><View style={[styles.cardIcon, styles.cardRed]} /><Text style={styles.cardsText}>{discipline.reds} rojas</Text></View>
        <Text style={styles.cardsCycle}>Ciclo: {discipline.cycle}/{YELLOW_LIMIT}</Text>
      </View>

      <Section title="Carta de la liga" action="Compartir" onAction={() => setSharing(true)}>
        <Pressable onPress={() => setSharing(true)} style={({ pressed }) => [styles.fifa, pressed && pressedFx]}>
          <LeagueFifaCard playerId={player.id} width={232} />
        </Pressable>
        <Text style={styles.fifaHint}>
          {card.provisional
            ? `La media aparece al jugar ${3 - card.matches_played > 1 ? `${3 - card.matches_played} partidos más` : '1 partido más'}.`
            : 'Se actualiza cada jornada con goles, asistencias, victorias y MVP.'}
        </Text>
      </Section>

      {hasAbout && (
        <Section title="Sobre mí">
          <Card>
            {!!player.bio && <Text style={styles.bio}>{player.bio}</Text>}
            {(!!player.foot || !!player.instagram) && (
              <View style={[styles.facts, !!player.bio && styles.factsSpaced]}>
                {!!player.foot && (
                  <View style={styles.fact}>
                    <Ionicons name="footsteps-outline" size={15} color={L.muted} />
                    <Text style={styles.factText}>{player.foot}</Text>
                  </View>
                )}
                {!!player.instagram && (
                  <Pressable onPress={() => Linking.openURL(`https://instagram.com/${player.instagram}`)} style={styles.fact}>
                    <Ionicons name="logo-instagram" size={15} color={L.muted} />
                    <Text style={[styles.factText, { color: L.text }]}>@{player.instagram}</Text>
                  </Pressable>
                )}
              </View>
            )}
          </Card>
        </Section>
      )}

      <Section title="Partidos">
        {appearances.length ? (
          <Card style={styles.list}>
            {appearances.map(({ match, opponentId, own, other, goals, assists, mvp, yellow, red, starter }, index) => {
              const result = own > other ? 'V' : own < other ? 'D' : 'E';
              return (
                <View key={match.id}>
                  {index > 0 && <Divider />}
                  <Pressable onPress={() => navigation.navigate('LeagueMatchDetail', { matchId: match.id })} style={({ pressed }) => [styles.match, pressed && pressedFx]}>
                    <View style={[styles.result, styles[`result${result}`]]}><Text style={styles.resultText}>{result}</Text></View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.opponent}>
                        <Text style={styles.vs}>vs</Text>
                        <Crest teamId={opponentId} size={18} />
                        <Text numberOfLines={1} style={styles.opponentName}>{getTeam(opponentId).name}</Text>
                      </View>
                      <Text style={styles.matchMeta}>Jornada {match.round} · {own}-{other} · {starter ? 'Titular' : 'Suplente'}</Text>
                    </View>
                    <View style={styles.marks}>
                      {Array.from({ length: goals }).map((_, i) => <Ionicons key={`g${i}`} name="football" size={13} color={L.soft} />)}
                      {assists > 0 && <Text style={styles.assist}>A{assists > 1 ? assists : ''}</Text>}
                      {yellow && <View style={styles.card} />}
                      {red && <View style={[styles.card, styles.cardRed]} />}
                      {mvp && <Ionicons name="star" size={13} color={L.gold} />}
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </Card>
        ) : (
          <Text style={styles.empty}>Todavía no ha disputado ningún partido.</Text>
        )}
      </Section>
      {interestOpen && <InterestSheet playerId={player.id} onClose={() => setInterestOpen(false)} />}
      <LeagueCardShareModal visible={sharing} onClose={() => setSharing(false)} playerId={player.id} />
    </LeagueScreen>
  );
}

function playerMatches(player) {
  return leagueOfTeam(player.teamId).finishedMatches.flatMap((match) => {
    const side = match.homeId === player.teamId ? 'home' : match.awayId === player.teamId ? 'away' : null;
    if (!side) return [];
    const lineup = match.lineups[side];
    const starter = lineup.starters.some((item) => item.id === player.id);
    const sub = lineup.bench.slice(0, 2).some((item) => item.id === player.id);
    if (!starter && !sub) return [];
    const own = side === 'home' ? match.homeScore : match.awayScore;
    const other = side === 'home' ? match.awayScore : match.homeScore;
    return [{
      match,
      starter,
      own,
      other,
      opponentId: side === 'home' ? match.awayId : match.homeId,
      goals: match.events.filter((event) => event.type === 'goal' && event.playerId === player.id).length,
      assists: match.events.filter((event) => event.type === 'goal' && event.assistId === player.id).length,
      yellow: match.events.some((event) => event.type === 'yellow' && event.playerId === player.id),
      red: match.events.some((event) => event.type === 'red' && event.playerId === player.id),
      mvp: match.mvpId === player.id,
    }];
  }).reverse();
}

function Tag({ text, accent }) {
  return <View style={[styles.tag, accent && styles.tagAccent]}><Text style={[styles.tagText, accent && { color: L.accent }]}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  transfer: { backgroundColor: 'rgba(96,165,250,0.08)', borderColor: 'rgba(96,165,250,0.3)', borderWidth: 1 },
  interestButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, marginBottom: 16, borderRadius: 14, backgroundColor: L.accent },
  interestText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  interestSent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, marginBottom: 16, borderRadius: 14, backgroundColor: 'rgba(52,211,153,0.08)', borderWidth: 1, borderColor: 'rgba(52,211,153,0.3)' },
  interestSentText: { color: L.win, fontSize: 13, fontWeight: '800' },
  fifa: { alignItems: 'center', paddingVertical: 8 },
  fifaHint: { color: L.muted, fontSize: 12, textAlign: 'center', marginTop: 12, paddingHorizontal: 24 },
  hero: { alignItems: 'center', paddingTop: 24, paddingBottom: 18, paddingHorizontal: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: L.surface, borderWidth: 1, borderColor: L.line, marginTop: 4 },
  bigNumber: { position: 'absolute', right: 14, top: -10, fontSize: 120, fontWeight: '900', letterSpacing: -4 },
  name: { color: L.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.4, marginTop: 12, textAlign: 'center' },
  nickname: { color: L.soft, fontSize: 14, fontStyle: 'italic', marginTop: 2 },
  tags: { flexDirection: 'row', gap: 6, marginTop: 10 },
  tag: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.07)' },
  tagAccent: { backgroundColor: L.accentSoft },
  tagText: { color: L.soft, fontSize: 11, fontWeight: '800' },
  team: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.25)' },
  teamName: { color: L.text, fontSize: 13, fontWeight: '700' },
  stats: { flexDirection: 'row', gap: 8, marginTop: 10 },
  cardsRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12, marginBottom: 26, paddingHorizontal: 4 },
  cardsItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardsText: { color: L.soft, fontSize: 12, fontWeight: '700' },
  cardsCycle: { marginLeft: 'auto', color: L.subtle, fontSize: 12, fontWeight: '700' },
  cardIcon: { width: 10, height: 14, borderRadius: 2, backgroundColor: '#FACC15' },
  cardRed: { backgroundColor: '#EF4444' },
  discipline: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, marginTop: 12, borderWidth: 1 },
  disciplineOut: { backgroundColor: 'rgba(248,113,113,0.07)', borderColor: 'rgba(248,113,113,0.3)' },
  disciplineWarn: { backgroundColor: 'rgba(251,191,36,0.07)', borderColor: 'rgba(251,191,36,0.3)' },
  disciplineTitle: { fontSize: 14, fontWeight: '800' },
  disciplineText: { color: L.soft, fontSize: 12, marginTop: 2 },
  bio: { color: L.soft, fontSize: 14, lineHeight: 21 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  factsSpaced: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: L.line },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  factText: { color: L.muted, fontSize: 13, fontWeight: '600' },
  list: { paddingVertical: 2, paddingHorizontal: 14 },
  match: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  result: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  resultV: { backgroundColor: 'rgba(52,211,153,0.15)' },
  resultE: { backgroundColor: 'rgba(156,163,175,0.15)' },
  resultD: { backgroundColor: 'rgba(248,113,113,0.15)' },
  resultText: { color: L.text, fontSize: 12, fontWeight: '800' },
  opponent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  vs: { color: L.subtle, fontSize: 11, fontWeight: '700' },
  opponentName: { flexShrink: 1, color: L.text, fontSize: 14, fontWeight: '700' },
  matchMeta: { color: L.subtle, fontSize: 11, marginTop: 3 },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  assist: { color: L.soft, fontSize: 11, fontWeight: '800' },
  card: { width: 9, height: 12, borderRadius: 2, backgroundColor: '#FACC15' },
  empty: { color: L.muted, fontSize: 13 },
});
