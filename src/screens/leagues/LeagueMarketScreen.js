import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, Chips, Crest, Divider, L, LeagueScreen, PageTitle, pressedFx, Section, Segmented, withLiveLeague } from '../../components/leagues/LeagueUI';
import LeaguePlayerAvatar from '../../components/leagues/LeaguePlayerAvatar';
import { InterestCard, InterestSheet, OverallBadge, POSITION_NAMES } from '../../components/leagues/TransferParts';
import { getTeam, leagueOfTeam } from '../../data/leaguePreviewData';
import { DEMO_CAPTAIN_TEAM_ID, DEMO_PLAYER_ID, useTeamProfiles } from '../../data/leagueTeamProfiles';
import {
  activeInterest, canSign, completedTransfers, interestsFrom, interestsInto, isListed, marketFor, marketPlayer, MAX_SIGNINGS,
  signingsOf, toggleListed, TRANSFER_RULES, useTransfers,
} from '../../data/leagueTransfers';

const POSITIONS = [['all', 'Todos'], ['POR', 'Porteros'], ['DEF', 'Defensas'], ['MED', 'Medios'], ['DEL', 'Delanteros']];

function LeagueMarketScreen({ navigation, route, league }) {
  useTeamProfiles();
  useTransfers();
  const [view, setView] = useState(route.params?.view || 'market');
  const [position, setPosition] = useState('all');
  const [target, setTarget] = useState(null);
  const myTeam = getTeam(DEMO_CAPTAIN_TEAM_ID);
  const mine = leagueOfTeam(DEMO_CAPTAIN_TEAM_ID).id === league.id;
  const received = interestsInto(DEMO_CAPTAIN_TEAM_ID).filter((interest) => interest.status === 'open' || interest.status === 'agreed');
  const pendingForMe = received.filter((interest) => interest.status === 'open').length;
  const openPlayer = (playerId) => navigation.navigate('LeaguePlayer', { playerId });

  return (
    <LeagueScreen onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('LeagueHome'))} backLabel="Atrás">
      <PageTitle kicker={`MERCADO · ${league.name.toUpperCase()}`} title="Bolsa de jugadores" subtitle="Agentes libres y jugadores abiertos a ofertas. Si te interesa alguien, le avisamos a él y a su capitán." />
      <Segmented
        options={[
          ['market', 'Bolsa'],
          ['mine', `Mi equipo${pendingForMe ? ` · ${pendingForMe}` : ''}`],
          ['history', 'Traspasos'],
        ]}
        value={view}
        onChange={setView}
        style={styles.segmented}
      />

      {view === 'market' && (
        <Market league={league} mine={mine} myTeam={myTeam} position={position} setPosition={setPosition} onInterest={setTarget} onPlayer={openPlayer} />
      )}
      {view === 'mine' && (
        mine ? <MyTeam received={received} onPlayer={openPlayer} /> : <NotMyLeague city={league.name} />
      )}
      {view === 'history' && <History league={league} onPlayer={openPlayer} />}

      <Rules />
      {target && <InterestSheet playerId={target} onClose={() => setTarget(null)} />}
    </LeagueScreen>
  );
}

function Market({ league, mine, myTeam, position, setPosition, onInterest, onPlayer }) {
  const all = marketFor(league.id);
  const list = all.filter((player) => position === 'all' || player.position === position);
  const listedMe = isListed(DEMO_PLAYER_ID);
  const signings = signingsOf(myTeam.id);
  const full = !canSign(myTeam.id);

  return (
    <>
      {mine && (
        <Card style={styles.status}>
          <View style={styles.statusRow}>
            <Ionicons name="megaphone-outline" size={18} color={listedMe ? L.accentLight : L.muted} />
            <View style={{ flex: 1 }}>
              <Text style={styles.statusTitle}>Abierto a ofertas</Text>
              <Text style={styles.statusText}>{listedMe ? 'Apareces en la bolsa: otros equipos pueden mostrar interés por ti.' : 'Actívalo si te gustaría cambiar de equipo.'}</Text>
            </View>
            <Switch value={listedMe} onValueChange={() => toggleListed(DEMO_PLAYER_ID)} trackColor={{ true: L.accent, false: 'rgba(255,255,255,0.15)' }} thumbColor="#fff" />
          </View>
          <Divider />
          <View style={styles.statusRow}>
            <Crest teamId={myTeam.id} size={22} />
            <Text style={[styles.statusText, { flex: 1, marginTop: 0 }]}>Altas de {myTeam.name} esta temporada</Text>
            <Text style={[styles.signings, full && { color: L.gold }]}>{signings}/{MAX_SIGNINGS}</Text>
          </View>
        </Card>
      )}

      <Chips options={POSITIONS.map(([key, label]) => [key, label, key === 'all' ? all.length : all.filter((player) => player.position === key).length])} value={position} onChange={setPosition} />

      <View style={{ marginTop: 14 }}>
        {list.length === 0 && <Text style={styles.empty}>No hay {POSITIONS.find(([key]) => key === position)[1].toLowerCase()} en la bolsa ahora mismo.</Text>}
        {list.map((player) => (
          <MarketRow key={player.id} player={player} mine={mine} full={full} onInterest={onInterest} onPlayer={onPlayer} />
        ))}
      </View>
    </>
  );
}

function MarketRow({ player, mine, full, onInterest, onPlayer }) {
  const ownTeam = player.teamId === DEMO_CAPTAIN_TEAM_ID;
  const sent = activeInterest(DEMO_CAPTAIN_TEAM_ID, player.id);
  let action = null;
  if (!mine) action = null;
  else if (ownTeam) action = <Text style={styles.ownTag}>{player.id === DEMO_PLAYER_ID ? 'Eres tú' : 'Tu equipo'}</Text>;
  else if (sent) action = <View style={styles.sentTag}><Ionicons name="checkmark" size={13} color={L.win} /><Text style={styles.sentText}>Enviado</Text></View>;
  else {
    action = (
      <Pressable disabled={full} onPress={() => onInterest(player.id)} style={({ pressed }) => [styles.interest, full && { opacity: 0.4 }, pressed && pressedFx]}>
        <Ionicons name="hand-right-outline" size={14} color="#fff" />
        <Text style={styles.interestText}>Me interesa</Text>
      </Pressable>
    );
  }

  return (
    <Card style={styles.row} onPress={player.free ? undefined : () => onPlayer(player.id)}>
      <View style={styles.rowTop}>
        <LeaguePlayerAvatar name={player.name} playerId={player.free ? undefined : player.id} size={46} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{player.name}</Text>
          <View style={styles.tags}>
            <Text style={styles.tag}>{POSITION_NAMES[player.position]}</Text>
            {player.free ? (
              <Text style={[styles.tag, styles.freeTag]}>Agente libre · {player.age} años</Text>
            ) : (
              <View style={styles.teamTag}><Crest teamId={player.teamId} size={14} /><Text style={styles.tag}>{getTeam(player.teamId).short}</Text></View>
            )}
          </View>
        </View>
        <OverallBadge playerId={player.id} />
      </View>
      {player.free && (
        <View style={styles.free}>
          <Text style={styles.note}>{player.note}</Text>
          <View style={styles.availability}><Ionicons name="calendar-outline" size={12} color={L.muted} /><Text style={styles.availabilityText}>{player.availability}</Text></View>
        </View>
      )}
      {action && <View style={styles.rowAction}>{action}</View>}
    </Card>
  );
}

function MyTeam({ received, onPlayer }) {
  const sent = interestsFrom(DEMO_CAPTAIN_TEAM_ID);
  return (
    <>
      <Section title="Recibidas" style={styles.firstSection}>
        {received.length ? received.map((interest) => <InterestCard key={interest.id} interest={interest} onOpenPlayer={onPlayer} />) : (
          <Text style={styles.empty}>Nadie ha preguntado por tus jugadores todavía.</Text>
        )}
      </Section>
      <Section title="Enviadas">
        {sent.length ? sent.map((interest) => <InterestCard key={interest.id} interest={interest} onOpenPlayer={onPlayer} />) : (
          <Text style={styles.empty}>Aún no has mostrado interés por nadie. Busca en la bolsa.</Text>
        )}
      </Section>
    </>
  );
}

function History({ league, onPlayer }) {
  const done = completedTransfers(league.id);
  if (!done.length) return <Text style={styles.empty}>Todavía no hay traspasos oficiales en {league.name}.</Text>;
  return (
    <Card style={styles.flush}>
      {done.map((interest, index) => {
        const player = marketPlayer(interest.playerId);
        return (
          <View key={interest.id}>
            {index > 0 && <Divider />}
            <Pressable disabled={player.free} onPress={() => onPlayer(player.id)} style={({ pressed }) => [styles.historyRow, pressed && pressedFx]}>
              <LeaguePlayerAvatar name={player.name} playerId={player.free ? undefined : player.id} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>{player.name}</Text>
                <Text style={styles.historyMeta}>Juega desde la jornada {interest.decision?.round}</Text>
              </View>
              {interest.playerTeamId ? <Crest teamId={interest.playerTeamId} size={24} /> : <Text style={styles.historyFree}>Libre</Text>}
              <Ionicons name="arrow-forward" size={14} color={L.muted} />
              <Crest teamId={interest.fromTeamId} size={24} />
            </Pressable>
          </View>
        );
      })}
    </Card>
  );
}

function NotMyLeague({ city }) {
  return <Text style={styles.empty}>Tu equipo juega en otra ciudad. Puedes ojear la bolsa de {city}, pero solo puedes fichar en tu liga.</Text>;
}

function Rules() {
  const [open, setOpen] = useState(false);
  return (
    <Card style={styles.rules}>
      <Pressable onPress={() => setOpen(!open)} style={styles.rulesHead}>
        <Ionicons name="document-text-outline" size={16} color={L.muted} />
        <Text style={styles.rulesTitle}>Normas del mercado</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={L.muted} />
      </Pressable>
      {open && TRANSFER_RULES.map((rule) => (
        <View key={rule} style={styles.rule}><View style={styles.ruleDot} /><Text style={styles.ruleText}>{rule}</Text></View>
      ))}
    </Card>
  );
}

export default withLiveLeague(LeagueMarketScreen);

const styles = StyleSheet.create({
  segmented: { marginBottom: 16 },
  firstSection: { marginTop: 4 },
  status: { marginBottom: 16, gap: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusTitle: { color: L.text, fontSize: 14, fontWeight: '800' },
  statusText: { color: L.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  signings: { color: L.text, fontSize: 15, fontWeight: '900' },
  row: { marginBottom: 10, padding: 14 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { color: L.text, fontSize: 15, fontWeight: '800' },
  tags: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  tag: { color: L.muted, fontSize: 12, fontWeight: '600' },
  freeTag: { color: L.win },
  teamTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  free: { marginTop: 10 },
  note: { color: L.soft, fontSize: 13, lineHeight: 18 },
  availability: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  availabilityText: { color: L.muted, fontSize: 12 },
  rowAction: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 },
  interest: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: L.accent },
  interestText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  sentTag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(52,211,153,0.1)' },
  sentText: { color: L.win, fontSize: 12, fontWeight: '800' },
  ownTag: { color: L.subtle, fontSize: 12, fontWeight: '700' },
  empty: { color: L.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingVertical: 24, paddingHorizontal: 12 },
  flush: { padding: 0, overflow: 'hidden' },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  historyMeta: { color: L.muted, fontSize: 12, marginTop: 2 },
  historyFree: { color: L.win, fontSize: 11, fontWeight: '800' },
  rules: { marginTop: 18 },
  rulesHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rulesTitle: { flex: 1, color: L.soft, fontSize: 14, fontWeight: '800' },
  rule: { flexDirection: 'row', gap: 10, marginTop: 10 },
  ruleDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: L.accentLight, marginTop: 7 },
  ruleText: { flex: 1, color: L.soft, fontSize: 13, lineHeight: 19 },
});
