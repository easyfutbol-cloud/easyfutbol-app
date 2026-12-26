import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DEFAULT_AVATAR } from '../../utils/defaultAvatar';
import { groupByTeam, positionShort, positionSummary } from '../../utils/matchDetail';
import { hasPlate, hasPlusFrame, splitByPlate } from '../../utils/plusLook';
import { LookAvatar, PlayerPlate } from '../plus/look/PlayerLook';

// Apuntados por equipo (camiseta blanca / negra) con los huecos libres de cada uno.
// Tocar un hueco libre elige esa camiseta para reservar.
function PlayerTile({ player, friendStatus, onOpen, onLongPress, onAdd }) {
  const position = positionShort(player.position);
  return (
    <TouchableOpacity
      style={[styles.tile, player.isFriend && styles.tileFriend]}
      onPress={() => player.id && onOpen?.(player)}
      onLongPress={() => player.id && onLongPress?.(player)}
      delayLongPress={300}
      accessibilityRole="button"
      accessibilityLabel={`${player.username}${position ? `, ${POSITION_NAMES[player.position]}` : ''}${player.isFriend ? ', amigo' : ''}`}
      accessibilityHint="Mantén pulsado para ver una vista previa del perfil"
    >
      <View style={hasPlusFrame(player.look) ? styles.framed : [styles.ring, player.ticketColor === 'black' ? styles.ringBlack : player.ticketColor === 'white' ? styles.ringWhite : styles.ringOrange, player.isFriend && styles.ringFriend]}>
        <LookAvatar look={player.look} size={44} ring={hasPlusFrame(player.look) ? 4 : 0}>
          <Image source={player.avatar ? { uri: player.avatar } : DEFAULT_AVATAR} defaultSource={DEFAULT_AVATAR} style={styles.avatar} />
        </LookAvatar>
        {position ? (
          <View style={[styles.pos, player.position === 'goalkeeper' && styles.posKeeper]}>
            <Text style={[styles.posText, player.position === 'goalkeeper' && styles.posKeeperText]}>{position}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.name, player.isPlus && styles.namePlus]} numberOfLines={1}>{player.username}</Text>
      {player.isFriend ? <Text style={styles.friend}>AMIGO</Text>
        : friendStatus === 'none' && onAdd ? (
          <TouchableOpacity onPress={() => onAdd(player)} hitSlop={6} style={styles.add} accessibilityRole="button" accessibilityLabel={`Añadir a ${player.username} como amigo`}>
            <Ionicons name="person-add" size={9} color="#fff" /><Text style={styles.addText}>Añadir</Text>
          </TouchableOpacity>
        ) : friendStatus === 'sent' ? <Text style={styles.sent}>ENVIADA</Text> : null}
    </TouchableOpacity>
  );
}

// Socio Plus con placa: fila entera con su diseño, y a la derecha posición y amistad.
function PlateRow({ player, friendStatus, animated, onOpen, onLongPress, onAdd }) {
  const position = positionShort(player.position);
  const keeper = player.position === 'goalkeeper';
  return (
    <PlayerPlate
      look={player.look} name={player.username} avatarUrl={player.avatar} height={74} animated={animated} style={styles.plate}
      onPress={() => player.id && onOpen?.(player)}
      onLongPress={() => player.id && onLongPress?.(player)}
      accessibilityLabel={`${player.username}${position ? `, ${POSITION_NAMES[player.position]}` : ''}, Plus${player.isFriend ? ', amigo' : ''}${player.look.counter ? `, ${player.look.counter.value} ${player.look.counter.unit}` : ''}`}
      accessibilityHint="Mantén pulsado para ver una vista previa del perfil"
      right={(
        <View style={styles.plateSide}>
          {position ? <View style={[styles.platePos, keeper && styles.posKeeper]}><Text style={[styles.platePosText, keeper && styles.posKeeperText]}>{position}</Text></View> : null}
          {player.isFriend ? <View style={styles.plateTag}><Text style={styles.friend}>AMIGO</Text></View>
            : friendStatus === 'none' && onAdd ? (
              <TouchableOpacity onPress={() => onAdd(player)} hitSlop={8} style={[styles.add, styles.plateAdd]} accessibilityRole="button" accessibilityLabel={`Añadir a ${player.username} como amigo`}>
                <Ionicons name="person-add" size={10} color="#fff" /><Text style={styles.addText}>Añadir</Text>
              </TouchableOpacity>
            ) : friendStatus === 'sent' ? <View style={styles.plateTag}><Text style={styles.sent}>ENVIADA</Text></View> : null}
        </View>
      )}
    />
  );
}

function FreeSlot({ color, onPick }) {
  return (
    <TouchableOpacity style={styles.tile} onPress={() => onPick?.(color)} disabled={!onPick} accessibilityRole="button" accessibilityLabel={`Hueco libre con camiseta ${color === 'white' ? 'blanca' : 'negra'}`}>
      <View style={[styles.free, color === 'white' ? styles.freeWhite : styles.freeBlack]}>
        <Ionicons name="add" size={20} color={color === 'white' ? '#d8d8dc' : '#8a8a92'} />
      </View>
      <Text style={styles.freeText}>Libre</Text>
    </TouchableOpacity>
  );
}

const POSITION_NAMES = { goalkeeper: 'portero', defender: 'defensa', midfielder: 'centrocampista', forward: 'delantero' };

function Team({ color, title, players, left, renderPlayer, renderPlate, onPickSlot }) {
  const { plates, rest } = splitByPlate(players);
  const free = Math.max(0, Math.min(Number(left) || 0, 10));
  const summary = positionSummary(players);
  return (
    <View style={styles.team}>
      <View style={styles.teamHeader}>
        <View style={[styles.dot, color === 'white' ? styles.dotWhite : color === 'black' ? styles.dotBlack : styles.dotOrange]} />
        <Text style={styles.teamTitle}>{title}</Text>
        <Text style={styles.teamCount}>{players.length}{left != null && color !== 'other' ? ` · ${free ? `${free} libre${free > 1 ? 's' : ''}` : 'completo'}` : ''}</Text>
      </View>
      {summary.text ? (
        <Text style={styles.summary}>
          {summary.text}
          {summary.noGoalkeeper ? <Text style={styles.noKeeper}>{'  ·  Sin portero'}</Text> : null}
        </Text>
      ) : null}
      {plates.map(renderPlate)}
      <View style={styles.grid}>
        {rest.map(renderPlayer)}
        {color !== 'other' && Array.from({ length: free }, (_, index) => <FreeSlot key={`free-${color}-${index}`} color={color} onPick={onPickSlot} />)}
      </View>
    </View>
  );
}

export default function TeamLineups({ players, whiteLeft, blackLeft, statusFor, onOpen, onLongPress, onAdd, onPickSlot }) {
  const teams = groupByTeam(players);
  // Como mucho 6 placas en movimiento por partido, para no gastar batería.
  const animatedKeys = new Set([...teams.white, ...teams.black, ...teams.other].filter((p) => hasPlate(p.look)).slice(0, 6).map((p) => p.key));
  const renderPlate = (player) => (
    <PlateRow key={player.key} player={player} friendStatus={statusFor?.(player.id)} animated={animatedKeys.has(player.key)} onOpen={onOpen} onLongPress={onLongPress} onAdd={onAdd} />
  );
  const renderPlayer = (player) => (
    <PlayerTile key={player.key} player={player} friendStatus={statusFor?.(player.id)} onOpen={onOpen} onLongPress={onLongPress} onAdd={onAdd} />
  );
  return (
    <View>
      <Team color="white" title="Blancas" players={teams.white} left={whiteLeft} renderPlayer={renderPlayer} renderPlate={renderPlate} onPickSlot={onPickSlot} />
      <Team color="black" title="Negras" players={teams.black} left={blackLeft} renderPlayer={renderPlayer} renderPlate={renderPlate} onPickSlot={onPickSlot} />
      {teams.other.length ? <Team color="other" title="Sin camiseta" players={teams.other} renderPlayer={renderPlayer} renderPlate={renderPlate} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { marginBottom: 7 },
  plateSide: { alignItems: 'flex-end', gap: 4 },
  platePos: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: 'rgba(6,6,8,0.8)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  platePosText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  plateTag: { paddingHorizontal: 6, paddingBottom: 2, borderRadius: 7, backgroundColor: 'rgba(6,6,8,0.8)' },
  plateAdd: { marginTop: 0 },
  team: { marginTop: 12 },
  teamHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  summary: { color: '#9a9aa2', fontSize: 11, fontWeight: '800', letterSpacing: 0.3, marginBottom: 6, marginLeft: 20 },
  noKeeper: { color: '#FF7A32' },
  pos: { position: 'absolute', bottom: -6, alignSelf: 'center', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6, backgroundColor: '#0d0d0f', borderWidth: 1, borderColor: '#3a3a40' },
  posText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 0.4 },
  posKeeper: { backgroundColor: '#FF5A00', borderColor: '#FF5A00' },
  posKeeperText: { color: '#0d0d0f' },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  dotWhite: { backgroundColor: '#f4f4f4', borderColor: '#fff' },
  dotBlack: { backgroundColor: '#0b0b0d', borderColor: '#55555c' },
  dotOrange: { backgroundColor: '#FF5A00', borderColor: '#FF5A00' },
  teamTitle: { color: '#fff', fontSize: 14, fontWeight: '900' },
  teamCount: { color: '#8a8a92', fontSize: 12, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  tile: { width: '25%', alignItems: 'center', paddingHorizontal: 3, paddingVertical: 6, borderRadius: 14 },
  tileFriend: { backgroundColor: 'rgba(255,90,0,.12)' },
  ring: { width: 52, height: 52, borderRadius: 26, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  framed: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }, // el marco Plus hace de aro
  ringWhite: { borderColor: '#f4f4f4' },
  ringBlack: { borderColor: '#2b2b31' },
  ringOrange: { borderColor: '#FF5A00' },
  ringFriend: { borderColor: '#FF5A00' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#22252b' },
  name: { color: '#e8e8ec', fontSize: 11, fontWeight: '700', marginTop: 7, maxWidth: '100%' },
  namePlus: { color: '#D9DFE8', fontWeight: '900' },
  friend: { color: '#FF5A00', fontSize: 9, fontWeight: '900', marginTop: 2 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3, backgroundColor: '#FF5A00', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  addText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  sent: { color: '#7bcb90', fontSize: 9, fontWeight: '900', marginTop: 3 },
  free: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  freeWhite: { borderColor: 'rgba(255,255,255,.35)' },
  freeBlack: { borderColor: 'rgba(140,140,150,.45)' },
  freeText: { color: '#6f6f78', fontSize: 11, fontWeight: '700', marginTop: 4 },
});
