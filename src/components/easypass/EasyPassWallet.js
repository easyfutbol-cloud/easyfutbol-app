import React, { useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import easypassLogo from '../../../assets/easypass-logo.png';

// EasyPass (opción A): la sede se elige solo al entrar (pantalla anterior) y aquí no se
// vuelve a mostrar. Tu saldo de esa sede, los packs en cuadrícula con el precio final y, tachado, lo que costaría comprarlos sueltos a
// precio normal; un único botón que dice lo que compras; regalar, Plus y movimientos.

const ORANGE = '#FF5A00';
const GREEN = '#3ecf6a';
const COIN = 34;

export const euro = (cents) => {
  const v = Number(cents || 0) / 100;
  return `${Number.isInteger(v) ? v : v.toFixed(2).replace('.', ',')} €`;
};
const shortDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
};

// Lo que costaría el pack comprando EasyPass sueltos a precio de lista (sin Plus ni ofertas).
export function priceInfo(pack, packs) {
  const amount = Number(pack.displayAmount || 0);
  const final = Number(pack.displayPriceCents || 0);
  const single = packs.find((p) => Number(p.displayAmount) === 1);
  const unitList = Number(single?.original_price_cents ?? single?.displayOriginalPriceCents ?? 0);
  const wouldCost = unitList > 0 ? unitList * amount : Number(pack.displayOriginalPriceCents || 0);
  const saving = Math.max(0, wouldCost - final);
  return {
    amount,
    final,
    wouldCost: saving > 0 ? wouldCost : null,
    saving,
    percent: saving > 0 && wouldCost ? Math.round((saving / wouldCost) * 100) : 0,
    unit: amount ? final / amount : final,
  };
}

function discountNote(pack, sitePromo) {
  if (pack.first_pack_discount_applied) return `Precio de tu primera compra (−${pack.first_pack_discount_percent} %) · solo una vez. Es personal: no se puede regalar ni pasar la plaza`;
  const plus = pack.plus_discount_applied ? ` + Plus −${pack.discount_percent} %` : '';
  if (pack.personal_discount_applied) return `Incluye tu descuento de −${pack.personal_discount_percent} %${plus} · solo una vez`;
  if (pack.site_promo_applied) return `Incluye ${sitePromo?.label || 'la oferta'} −${pack.site_promo_percent} %${plus}`;
  if (pack.plus_discount_applied) return `Incluye tu −${pack.discount_percent} % de Plus`;
  return null;
}

function PackTile({ pack, info, best, selected, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.pack, selected && styles.packOn]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${info.amount} EasyPass por ${euro(info.final)}${info.wouldCost ? `, antes ${euro(info.wouldCost)}` : ''}`}
    >
      {best ? <View style={styles.bestTag}><Text style={styles.bestText}>MEJOR PRECIO</Text></View> : null}
      {pack.first_pack_discount_applied ? <View style={styles.bestTag}><Text style={styles.bestText}>1ª COMPRA</Text></View> : null}
      <Text style={styles.packAmount}>{info.amount}</Text>
      <Text style={styles.packUnit}>EASYPASS</Text>
      <Text style={styles.packPrice}>{euro(info.final)}</Text>
      {info.wouldCost ? <Text style={styles.packWas}>{euro(info.wouldCost)}</Text> : <Text style={styles.packWasEmpty}> </Text>}
      {info.percent ? <Text style={styles.packOff}>−{info.percent} %</Text> : <Text style={styles.packOffMuted}>suelto</Text>}
    </TouchableOpacity>
  );
}

export default function EasyPassWallet({
  balance,
  packs,
  sitePromo,
  isPlus,
  buyingPackId,
  onBuy,
  onGift,
  onPlus,
  history,
  onRepeat,
  returnToMatch,
  onBackToMatch,
}) {
  const infos = useMemo(() => new Map(packs.map((p) => [p.id, priceInfo(p, packs)])), [packs]);
  const bestId = useMemo(() => {
    if (packs.length < 2) return null;
    return [...packs].sort((a, b) => infos.get(a.id).unit - infos.get(b.id).unit)[0]?.id ?? null;
  }, [packs, infos]);
  const defaultId = packs.find((p) => p.first_pack_discount_applied)?.id ?? bestId ?? packs[0]?.id ?? null;
  const [selectedId, setSelectedId] = useState(defaultId);
  const [allHistory, setAllHistory] = useState(false);

  // Al cambiar de ciudad (o recargar los packs) se vuelve a proponer el pack por defecto.
  useEffect(() => {
    if (!packs.some((p) => p.id === selectedId)) setSelectedId(defaultId);
  }, [packs, selectedId, defaultId]);

  const selected = packs.find((p) => p.id === selectedId);
  const info = selected ? infos.get(selected.id) : null;
  const note = selected ? discountNote(selected, sitePromo) : null;
  const shownHistory = allHistory ? history : history.slice(0, 3);
  const busy = buyingPackId !== null;

  const tiles = packs.map((p) => (
    <PackTile key={p.id} pack={p} info={infos.get(p.id)} best={p.id === bestId && !p.first_pack_discount_applied} selected={p.id === selectedId} onPress={() => setSelectedId(p.id)} />
  ));

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View style={styles.coin}><Image source={easypassLogo} style={styles.coinImg} /></View>
        <Text style={styles.title}>EasyPass</Text>
      </View>

      <View style={styles.balanceCard}>
        <Text style={styles.balanceValue}>{balance}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.balanceLabel}>{balance === 1 ? 'EasyPass disponible' : 'EasyPass disponibles'}</Text>
          <Text style={[styles.balanceHint, balance <= 1 && styles.balanceLow]}>
            {balance === 0 ? 'Recarga para reservar tu próximo partido' : balance === 1 ? 'Te queda uno: recarga antes de tu próximo partido' : '1 EasyPass = 1 partido'}
          </Text>
        </View>
      </View>

      {returnToMatch ? (
        <TouchableOpacity style={styles.backToMatch} onPress={onBackToMatch} activeOpacity={0.85} accessibilityRole="button">
          <Ionicons name="arrow-back" size={16} color="#fff" />
          <Text style={styles.backToMatchText}>Volver al partido</Text>
        </TouchableOpacity>
      ) : null}

      {sitePromo ? (
        <View style={styles.promo}>
          <Ionicons name="pricetag" size={16} color={ORANGE} />
          <Text style={styles.promoText}>
            <Text style={styles.promoStrong}>{sitePromo.label || 'Oferta'} −{sitePromo.percent} %</Text> en todos los packs, ya aplicado{sitePromo.endLabel ? ` hasta el ${sitePromo.endLabel}` : ''}.
          </Text>
        </View>
      ) : null}

      <Text style={[styles.section, styles.sectionPacks]}>Recargar</Text>

      {packs.length ? (
        <>
          <View style={styles.packGrid}>{tiles}</View>

          {selected && info ? (
            <View style={styles.summary}>
              <Text style={styles.summaryLine}>
                {info.amount} EasyPass{info.amount > 1 ? ` · ${euro(info.unit)} cada uno` : ''}
              </Text>
              <View style={styles.priceRow}>
                <Text style={styles.finalPrice}>{euro(info.final)}</Text>
                {info.wouldCost ? <Text style={styles.wasPrice}>{euro(info.wouldCost)}</Text> : null}
                {info.saving ? <View style={styles.savePill}><Text style={styles.saveText}>Ahorras {euro(info.saving)}</Text></View> : null}
              </View>
              {info.wouldCost ? <Text style={styles.summaryHint}>{info.amount > 1 ? `Tachado: ${info.amount} EasyPass sueltos a precio normal.` : 'Tachado: precio normal, sin descuento.'}</Text> : null}
              {note ? <Text style={styles.note}>{note}</Text> : null}
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.buy, busy && styles.buyBusy]}
            onPress={() => selected && onBuy(selected)}
            disabled={busy || !selected}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy, busy: buyingPackId === selected?.id }}
          >
            <Text style={styles.buyText}>
              {buyingPackId === selected?.id ? 'Abriendo pago…' : info ? `Comprar ${info.amount} por ${euro(info.final)}` : 'Comprar'}
            </Text>
          </TouchableOpacity>
        </>
      ) : (
        <Text style={styles.empty}>No hay packs disponibles ahora mismo.</Text>
      )}

      <View style={styles.actions}>
        <TouchableOpacity style={styles.action} onPress={onGift} activeOpacity={0.85} accessibilityRole="button">
          <Ionicons name="gift-outline" size={18} color={ORANGE} />
          <Text style={styles.actionText}>Regalar</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.action, styles.plus]} onPress={onPlus} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Abrir EasyFutbol Plus">
          <Ionicons name="star" size={16} color="#d7c6f2" />
          <Text style={[styles.actionText, styles.plusText]} numberOfLines={1}>{isPlus ? 'Tu Plus' : 'Hazte Plus'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.historyHead}>
        <Text style={styles.section}>Movimientos</Text>
        {history.length > 3 ? (
          <TouchableOpacity onPress={() => setAllHistory((v) => !v)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>{allHistory ? 'Ver menos' : 'Ver todo'}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {!history.length ? <Text style={styles.empty}>Todavía no tienes movimientos.</Text> : null}
      {shownHistory.map((m) => {
        const inbound = m.direction === 'in';
        return (
          <View key={m.id} style={styles.move}>
            <View style={[styles.moveIcon, inbound ? styles.moveIn : styles.moveOut]}>
              <Ionicons name={inbound ? 'arrow-down' : 'arrow-up'} size={15} color={inbound ? GREEN : '#ff8050'} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.moveTitle} numberOfLines={1}>{m.title}</Text>
              <Text style={styles.moveMeta} numberOfLines={1}>{[shortDate(m.created_at), m.explanation].filter(Boolean).join(' · ')}</Text>
            </View>
            {m.can_repeat ? (
              <TouchableOpacity style={styles.repeat} onPress={() => onRepeat(m)} accessibilityRole="button" accessibilityLabel={`Repetir ${m.title}`}>
                <Text style={styles.repeatText}>Repetir</Text>
              </TouchableOpacity>
            ) : null}
            <Text style={[styles.moveAmount, { color: inbound ? GREEN : '#ff8050' }]}>{m.amount > 0 ? '+' : ''}{m.amount}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coin: { width: COIN, height: COIN, borderRadius: COIN / 2, overflow: 'hidden' },
  coinImg: { position: 'absolute', width: COIN / 0.74, height: COIN / 0.74, left: -(COIN / 0.74 - COIN) / 2, top: -(COIN / 0.74 - COIN) / 2 },
  title: { flex: 1, color: '#fff', fontSize: 30, fontWeight: '900' },
  backToMatch: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12, paddingVertical: 11, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)' },
  backToMatchText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,90,0,0.10)', borderWidth: 1, borderColor: 'rgba(255,90,0,0.35)' },
  promoText: { flex: 1, color: '#e7d6cc', fontSize: 13 },
  promoStrong: { color: ORANGE, fontWeight: '900' },
  section: { color: '#fff', fontSize: 18, fontWeight: '900', marginTop: 22 },
  sectionPacks: { marginBottom: 4 },
  packGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, rowGap: 18, paddingTop: 10 },
  balanceCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, padding: 16, borderRadius: 18, backgroundColor: 'rgba(255,90,0,0.10)', borderWidth: 1, borderColor: 'rgba(255,90,0,0.4)' },
  balanceValue: { color: '#fff', fontSize: 48, fontWeight: '900' },
  balanceLabel: { color: '#fff', fontSize: 16, fontWeight: '900' },
  balanceHint: { color: '#b8a89e', fontSize: 12, marginTop: 2 },
  balanceLow: { color: '#f4c95d' },
  pack: { width: '31.5%', alignItems: 'center', paddingTop: 14, paddingBottom: 12, borderRadius: 16, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  packOn: { backgroundColor: 'rgba(255,90,0,0.14)', borderWidth: 2, borderColor: ORANGE },
  bestTag: { position: 'absolute', top: -10, backgroundColor: ORANGE, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  bestText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
  packAmount: { color: '#fff', fontSize: 28, fontWeight: '900' },
  packUnit: { color: '#9a9aa2', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  packPrice: { color: '#fff', fontSize: 16, fontWeight: '900', marginTop: 8 },
  packWas: { color: '#8a8a92', fontSize: 12, fontWeight: '700', textDecorationLine: 'line-through' },
  packWasEmpty: { fontSize: 12 },
  packOff: { color: GREEN, fontSize: 12, fontWeight: '900', marginTop: 2 },
  packOffMuted: { color: '#6b6b73', fontSize: 12, fontWeight: '700', marginTop: 2 },
  summary: { marginTop: 14 },
  summaryLine: { color: '#cfcfd4', fontSize: 13, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' },
  finalPrice: { color: '#fff', fontSize: 28, fontWeight: '900' },
  wasPrice: { color: '#8a8a92', fontSize: 17, fontWeight: '800', textDecorationLine: 'line-through' },
  savePill: { backgroundColor: 'rgba(62,207,106,0.14)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  saveText: { color: GREEN, fontSize: 12, fontWeight: '900' },
  summaryHint: { color: '#7a7a82', fontSize: 11, marginTop: 4 },
  note: { color: ORANGE, fontSize: 12, fontWeight: '800', marginTop: 6 },
  buy: { marginTop: 14, backgroundColor: ORANGE, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  buyBusy: { opacity: 0.6 },
  buyText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  empty: { color: '#9a9aa2', fontSize: 13, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 14, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  actionText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  plus: { backgroundColor: 'rgba(60,30,100,0.40)', borderColor: '#7b5ea7' },
  plusText: { color: '#d7c6f2' },
  historyHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 },
  link: { color: ORANGE, fontSize: 13, fontWeight: '800' },
  move: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2a2a30' },
  moveIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  moveIn: { backgroundColor: 'rgba(62,207,106,0.12)' },
  moveOut: { backgroundColor: 'rgba(255,128,80,0.12)' },
  moveTitle: { color: '#fff', fontSize: 14, fontWeight: '800' },
  moveMeta: { color: '#9a9aa2', fontSize: 12, marginTop: 1 },
  repeat: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  repeatText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  moveAmount: { fontSize: 17, fontWeight: '900', minWidth: 28, textAlign: 'right' },
});
