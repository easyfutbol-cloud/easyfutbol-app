import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { markPackOpened, markPacksOffered, offeredPacks, openedPacks, pendingPacks, storedUser } from '../../utils/cardPacks';
import PackOpening from './PackOpening';

// Se monta en la portada. Si hay cartas nuevas sin abrir, enseña el sobre (una
// vez: si se deja para luego, espera en el álbum). `onSettled` avisa cuando ya
// no va a mostrar nada, para que la encuesta y los popups esperen su turno.
export default function CardPackHost({ enabled, onSettled }) {
  const [state, setState] = useState(null); // { packs, player, userId, equipped }
  const checkedRef = useRef(false);
  const settledRef = useRef(false);

  const settle = useCallback(() => {
    setState(null);
    if (settledRef.current) return;
    settledRef.current = true;
    onSettled?.();
  }, [onSettled]);

  useEffect(() => {
    if (!enabled || checkedRef.current) return;
    checkedRef.current = true;
    (async () => {
      try {
        const user = await storedUser();
        if (!user?.id) { settle(); return; }
        const { data } = await api.get('/weekly-cards/me');
        const seen = [...await openedPacks(user.id), ...await offeredPacks(user.id)];
        const packs = pendingPacks(data?.cards, seen);
        if (!packs.length) { settle(); return; }
        // Foto y mote al día: los guardados en el móvil no los traen.
        const profile = await api.get(`/player-profile/${user.id}`).then((res) => res.data?.user).catch(() => null);
        await markPacksOffered(user.id, packs.map((card) => card.key));
        setState({ packs, userId: user.id, equipped: data.equipped_card_key || null, player: { name: profile?.name || user.name, nickname: profile?.nickname || null, avatarUrl: profile?.avatar_url || user.avatar_url || null } });
      } catch {
        settle(); // sin red: el sobre saldrá la próxima vez
      }
    })();
  }, [enabled, settle]);

  if (!state?.packs.length) return null;
  const next = () => (state.packs.length > 1 ? setState((s) => ({ ...s, packs: s.packs.slice(1) })) : settle());
  return (
    <PackOpening
      item={state.packs[0]} player={state.player} equippedKey={state.equipped} left={state.packs.length - 1}
      onOpened={(key) => markPackOpened(state.userId, key)}
      onEquipped={(key) => setState((s) => ({ ...s, equipped: key }))}
      onNext={next} onLater={settle}
    />
  );
}
