import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SocialAvatar } from './SocialComponents';

// Portada de Social (opción A): tus amigos en círculos (aro naranja si juegan pronto),
// lo que tienes pendiente (invitaciones y solicitudes) con su botón, los partidos a los
// que van tus amigos con "Únete", accesos a Top / Ligas / Hall of Fame y sugerencias.

const ORANGE = '#FF5A00';
const GOLD = '#f4c95d';
const GREEN = '#3ecf6a';
const SOON_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CIRCLES = 15;

const toDate = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const timeOf = (d) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

function whenShort(d) {
  const now = new Date();
  const tomorrow = new Date(); tomorrow.setDate(now.getDate() + 1);
  if (sameDay(d, now)) return `Hoy ${d.getHours()}h`;
  if (sameDay(d, tomorrow)) return `Mañ ${d.getHours()}h`;
  return cap(d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', ''));
}
function whenLong(d) {
  const now = new Date();
  const tomorrow = new Date(); tomorrow.setDate(now.getDate() + 1);
  const day = sameDay(d, now) ? 'Hoy' : sameDay(d, tomorrow) ? 'Mañana' : cap(d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace('.', ''));
  return `${day} · ${timeOf(d)}`;
}
const isSoon = (friend) => {
  const d = toDate(friend.next_match?.starts_at);
  return d && d.getTime() - Date.now() < SOON_MS;
};
function namesLine(names, withMe) {
  const list = withMe ? [...names, 'tú'] : names;
  if (list.length <= 1) return list[0] || '';
  if (list.length <= 3) return `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;
  return `${list.slice(0, 2).join(', ')} y ${list.length - 2} más`;
}

function Section({ title, action, onAction }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.section}>{title}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={styles.sectionAction}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function Circle({ friend, onPress }) {
  const soon = isSoon(friend);
  const d = soon ? toDate(friend.next_match.starts_at) : null;
  return (
    <TouchableOpacity style={styles.circle} onPress={onPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`${friend.name}${d ? `, juega ${whenLong(d)}` : ''}`}>
      <View style={[styles.ring, soon && styles.ringSoon]}>
        <SocialAvatar uri={friend.avatar_url} name={friend.name} size={54} />
      </View>
      <Text style={[styles.circleLabel, soon && styles.circleLabelSoon]} numberOfLines={1}>{d ? whenShort(d) : firstName(friend.nickname || friend.name)}</Text>
    </TouchableOpacity>
  );
}

function AddPanel({ onQr, onScan, onInvite }) {
  const items = [
    ['qr-code-outline', 'Mi QR', onQr],
    ['scan-outline', 'Escanear', onScan],
    ['paper-plane-outline', 'Invitar', onInvite],
  ];
  return (
    <View style={styles.addPanel}>
      {items.map(([icon, label, onPress]) => (
        <TouchableOpacity key={label} style={styles.addItem} onPress={onPress} activeOpacity={0.85} accessibilityRole="button">
          <Ionicons name={icon} size={18} color={ORANGE} />
          <Text style={styles.addLabel}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function PendingRow({ avatar, name, text, sub, primary, onPrimary, onSecondary, secondaryLabel, onOpen, highlight }) {
  return (
    <TouchableOpacity style={styles.pendingRow} onPress={onOpen} activeOpacity={0.85} accessibilityRole="button">
      <SocialAvatar uri={avatar} name={name} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={styles.pendingText} numberOfLines={1}>{text}</Text>
        {sub ? <Text style={styles.pendingSub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {highlight ? <View style={styles.newDot} /> : null}
      {onSecondary ? (
        <TouchableOpacity style={styles.iconBtn} onPress={onSecondary} hitSlop={6} accessibilityRole="button" accessibilityLabel={secondaryLabel}>
          <Ionicons name="close" size={16} color="#9a9aa2" />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity style={styles.primaryBtn} onPress={onPrimary} accessibilityRole="button">
        <Text style={styles.primaryBtnText}>{primary}</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

function FriendsMatch({ group, onPress }) {
  const { match, friends, joined, open } = group;
  const d = toDate(match.starts_at);
  const remaining = open ? Math.max(0, Number(open.spots_remaining ?? (Number(open.capacity) - Number(open.spots_taken)))) : null;
  const full = open && (Number(open.is_full) === 1 || open.is_full === true || remaining === 0);
  const meta = [open?.field_name, joined ? null : full ? 'completo' : Number.isFinite(remaining) ? `quedan ${remaining} plazas` : null].filter(Boolean).join(' · ');
  return (
    <TouchableOpacity style={[styles.matchCard, joined && styles.matchCardJoined]} onPress={onPress} activeOpacity={0.88} accessibilityRole="button" accessibilityLabel={`${d ? whenLong(d) : ''}. ${match.title}. Van ${namesLine(friends.map((f) => firstName(f.name)), joined)}`}>
      <View style={[styles.stack, { width: 34 + (Math.min(friends.length, 3) - 1) * 20 }]}>
        {friends.slice(0, 3).map((f, i) => (
          <View key={f.id} style={[styles.stackItem, { marginLeft: i ? -14 : 0, zIndex: 3 - i }]}>
            <SocialAvatar uri={f.avatar_url} name={f.name} size={34} />
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.matchWhen} numberOfLines={1}>{d ? whenLong(d) : ''}</Text>
        <Text style={styles.matchWho} numberOfLines={1}>Van {namesLine(friends.map((f) => firstName(f.name)), joined)}</Text>
        {meta ? <Text style={[styles.matchMeta, full && { color: '#9a9aa2' }]} numberOfLines={1}>{meta}</Text> : null}
      </View>
      {joined ? (
        <View style={styles.joinedPill}><Ionicons name="checkmark" size={13} color={GREEN} /><Text style={styles.joinedText}>Vas</Text></View>
      ) : (
        <View style={[styles.joinBtn, full && styles.joinBtnOff]}><Text style={styles.joinText}>{full ? 'Ver' : 'Únete'}</Text></View>
      )}
    </TouchableOpacity>
  );
}

function CommunityTile({ icon, color, label, badge, onPress }) {
  return (
    <TouchableOpacity style={styles.tile} onPress={onPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`${label}${badge ? `, ${badge} pendientes` : ''}`}>
      <Ionicons name={icon} size={24} color={color} />
      <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
      {badge ? <View style={styles.tileBadge}><Text style={styles.tileBadgeText}>{badge}</Text></View> : null}
    </TouchableOpacity>
  );
}

export default function SocialHome({
  friends,
  invitations,
  requests,
  openMatches,
  joinedIds,
  suggestions,
  leagueInvites,
  onOpenPlayer,
  onOpenMatch,
  onOpenInvitation,
  onDeclineInvitation,
  onAcceptRequest,
  onRejectRequest,
  onSeeInvitations,
  onSeeRequests,
  onAddSuggestion,
  onQr,
  onScan,
  onInvite,
  onTop,
  onLeagues,
  onHall,
  onAllFriends,
}) {
  const [adding, setAdding] = useState(false);
  const list = friends || [];
  const circles = useMemo(() => {
    // Primero los que juegan antes; el resto en el orden de siempre (con los que más has jugado).
    const soon = list.filter(isSoon).sort((a, b) => toDate(a.next_match.starts_at) - toDate(b.next_match.starts_at));
    return [...soon, ...list.filter((f) => !isSoon(f))].slice(0, MAX_CIRCLES);
  }, [list]);

  const activeInvites = (invitations || []).filter((i) => ['pending', 'viewed'].includes(i.status));
  const pending = [
    ...activeInvites.map((i) => ({ kind: 'invite', item: i })),
    ...(requests || []).map((r) => ({ kind: 'request', item: r })),
  ];
  const shown = pending.slice(0, 3);
  const hiddenInvites = activeInvites.length - shown.filter((p) => p.kind === 'invite').length;
  const hiddenRequests = (requests || []).length - shown.filter((p) => p.kind === 'request').length;

  // Partidos de esta semana a los que van tus amigos, agrupados por partido.
  const groups = useMemo(() => {
    const byMatch = new Map();
    for (const f of list) {
      if (!isSoon(f)) continue;
      const key = String(f.next_match.id);
      if (!byMatch.has(key)) byMatch.set(key, { match: f.next_match, friends: [] });
      byMatch.get(key).friends.push(f);
    }
    return [...byMatch.entries()]
      .map(([key, g]) => ({ ...g, joined: joinedIds?.has(key), open: openMatches?.get(key) }))
      .sort((a, b) => toDate(a.match.starts_at) - toDate(b.match.starts_at))
      .slice(0, 4);
  }, [list, joinedIds, openMatches]);

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.circles}>
        <TouchableOpacity style={styles.circle} onPress={() => setAdding((v) => !v)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Añadir amigos" accessibilityState={{ expanded: adding }}>
          <View style={[styles.ring, styles.ringAdd, adding && styles.ringAddOn]}>
            <Ionicons name={adding ? 'close' : 'person-add'} size={22} color={adding ? '#fff' : ORANGE} />
          </View>
          <Text style={[styles.circleLabel, styles.circleLabelSoon]}>Añadir</Text>
        </TouchableOpacity>
        {circles.map((f) => <Circle key={f.id} friend={f} onPress={() => onOpenPlayer(f.id)} />)}
        {list.length ? (
          <TouchableOpacity style={styles.circle} onPress={onAllFriends} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`Ver tus ${list.length} amigos`}>
            <View style={[styles.ring, styles.ringMore]}><Text style={styles.moreNum}>{list.length}</Text></View>
            <Text style={styles.circleLabel}>Ver todos</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
      {adding ? <AddPanel onQr={onQr} onScan={onScan} onInvite={onInvite} /> : null}
      {!list.length && friends ? (
        <Text style={styles.hint}>Añade a tus compañeros de partido y aquí verás cuándo juegan para apuntarte con ellos.</Text>
      ) : null}

      {pending.length ? (
        <View style={styles.pendingCard}>
          <Text style={styles.pendingTitle}>PENDIENTE · {pending.length}</Text>
          {shown.map(({ kind, item }) => {
            if (kind === 'invite') {
              const d = toDate(item.starts_at);
              return (
                <PendingRow
                  key={`i${item.id}`}
                  avatar={item.sender_avatar}
                  name={item.sender_name}
                  text={`${firstName(item.sender_name)} te invita a jugar`}
                  sub={[d ? whenLong(d) : null, item.title].filter(Boolean).join(' · ')}
                  highlight={item.status === 'pending'}
                  primary="Ver"
                  onPrimary={() => onOpenInvitation(item)}
                  onOpen={() => onOpenInvitation(item)}
                  onSecondary={() => onDeclineInvitation(item)}
                  secondaryLabel="Rechazar invitación"
                />
              );
            }
            return (
              <PendingRow
                key={`r${item.friendship_id}`}
                avatar={item.avatar_url}
                name={item.name}
                text={item.name}
                sub="Quiere ser tu amigo"
                primary="Aceptar"
                onPrimary={() => onAcceptRequest(item)}
                onOpen={() => onOpenPlayer(item.id)}
                onSecondary={() => onRejectRequest(item)}
                secondaryLabel="Rechazar solicitud"
              />
            );
          })}
          {hiddenInvites > 0 || hiddenRequests > 0 ? (
            <View style={styles.pendingMore}>
              {hiddenInvites > 0 ? <TouchableOpacity onPress={onSeeInvitations}><Text style={styles.sectionAction}>+{hiddenInvites} invitaciones</Text></TouchableOpacity> : null}
              {hiddenRequests > 0 ? <TouchableOpacity onPress={onSeeRequests}><Text style={styles.sectionAction}>+{hiddenRequests} solicitudes</Text></TouchableOpacity> : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {groups.length ? (
        <>
          <Section title="Tus amigos juegan" />
          {groups.map((g) => <FriendsMatch key={g.match.id} group={g} onPress={() => onOpenMatch(g.match)} />)}
        </>
      ) : null}

      <Section title="Comunidad" />
      <View style={styles.tiles}>
        <CommunityTile icon="trophy" color={GOLD} label="Top" onPress={onTop} />
        <CommunityTile icon="podium" color={ORANGE} label="Ligas" badge={leagueInvites} onPress={onLeagues} />
        <CommunityTile icon="ribbon" color={GOLD} label="Hall of Fame" onPress={onHall} />
      </View>

      {suggestions?.length ? (
        <>
          <Section title="Quizá conozcas" />
          {suggestions.slice(0, 4).map((s) => (
            <TouchableOpacity key={s.id} style={styles.suggestion} onPress={() => onOpenPlayer(s.id)} activeOpacity={0.85} accessibilityRole="button">
              <SocialAvatar uri={s.avatar_url} name={s.name} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.suggestionName, s.is_plus && styles.plusName]} numberOfLines={1}>{s.name}</Text>
                <Text style={styles.suggestionWhy} numberOfLines={1}>{s.reason}</Text>
              </View>
              <TouchableOpacity disabled={s.sent} onPress={() => onAddSuggestion(s)} style={[styles.addBtn, s.sent && styles.addBtnSent]} accessibilityRole="button" accessibilityLabel={`Añadir a ${s.name}`}>
                <Ionicons name={s.sent ? 'checkmark' : 'person-add'} size={13} color={s.sent ? GREEN : '#fff'} />
                <Text style={[styles.addBtnText, s.sent && { color: GREEN }]}>{s.sent ? 'Enviada' : 'Añadir'}</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circles: { gap: 12, paddingVertical: 4, paddingRight: 8 },
  circle: { width: 64, alignItems: 'center' },
  ring: { width: 62, height: 62, borderRadius: 31, borderWidth: 2.5, borderColor: '#2a2a30', alignItems: 'center', justifyContent: 'center' },
  ringSoon: { borderColor: ORANGE },
  ringAdd: { borderStyle: 'dashed', borderColor: ORANGE, backgroundColor: 'rgba(255,90,0,0.08)' },
  ringAddOn: { backgroundColor: ORANGE, borderStyle: 'solid' },
  ringMore: { backgroundColor: '#18181c' },
  moreNum: { color: '#fff', fontSize: 18, fontWeight: '900' },
  circleLabel: { color: '#cfcfd4', fontSize: 11, fontWeight: '700', marginTop: 5 },
  circleLabelSoon: { color: ORANGE, fontWeight: '900' },
  addPanel: { flexDirection: 'row', gap: 8, marginTop: 10 },
  addItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: '#2a2a30' },
  addLabel: { color: '#fff', fontSize: 13, fontWeight: '800' },
  hint: { color: '#9a9aa2', fontSize: 13, lineHeight: 19, marginTop: 10 },
  pendingCard: { marginTop: 16, padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,90,0,0.10)', borderWidth: 1, borderColor: 'rgba(255,90,0,0.4)' },
  pendingTitle: { color: ORANGE, fontSize: 11, fontWeight: '900', letterSpacing: 1, marginBottom: 2 },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  pendingText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  pendingSub: { color: '#b8a89e', fontSize: 12, marginTop: 1 },
  newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  iconBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  primaryBtn: { backgroundColor: ORANGE, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  primaryBtnText: { color: '#fff', fontSize: 13, fontWeight: '900' },
  pendingMore: { flexDirection: 'row', gap: 16, marginTop: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 },
  section: { color: '#fff', fontSize: 18, fontWeight: '900' },
  sectionAction: { color: ORANGE, fontSize: 13, fontWeight: '800' },
  matchCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: '#232329', marginBottom: 8 },
  matchCardJoined: { borderColor: 'rgba(62,207,106,0.35)' },
  stack: { flexDirection: 'row' },
  stackItem: { borderRadius: 19, borderWidth: 2, borderColor: '#141417' },
  matchWhen: { color: '#fff', fontSize: 15, fontWeight: '900' },
  matchWho: { color: '#cfcfd4', fontSize: 13, marginTop: 2 },
  matchMeta: { color: ORANGE, fontSize: 12, fontWeight: '700', marginTop: 2 },
  joinBtn: { backgroundColor: ORANGE, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  joinBtnOff: { backgroundColor: '#2a2a30' },
  joinText: { color: '#fff', fontSize: 13, fontWeight: '900' },
  joinedPill: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: 'rgba(62,207,106,0.5)' },
  joinedText: { color: GREEN, fontSize: 13, fontWeight: '900' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: 16, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: '#232329' },
  tileLabel: { color: '#fff', fontSize: 13, fontWeight: '800' },
  tileBadge: { position: 'absolute', top: 8, right: 8, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tileBadgeText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2a2a30' },
  suggestionName: { color: '#fff', fontSize: 14, fontWeight: '800' },
  plusName: { color: '#D9DFE8' },
  suggestionWhy: { color: '#9a9aa2', fontSize: 12, marginTop: 1 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: ORANGE, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 },
  addBtnSent: { backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(62,207,106,0.5)' },
  addBtnText: { color: '#fff', fontSize: 12, fontWeight: '900' },
});
