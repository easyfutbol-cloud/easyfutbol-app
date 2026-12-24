import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { storedUser } from '../../utils/cardPacks';
import { firstName, letterFor, letterOpen, letterSeen, markLetterSeen } from '../../utils/christmasLetter';
import LetterOpening from './LetterOpening';

// Se monta en la portada. El sobre sale solo una vez, se abra o se deje para
// luego; después se vuelve a ver desde el sobrecito de la cabecera.
// onAvailable: hay carta para este jugador. openSignal: cambia al tocar el sobrecito.
export default function ChristmasLetterHost({ enabled, onSettled, onAvailable, openSignal = 0 }) {
  const [letter, setLetter] = useState(null); // { userId, name, content }
  const [visible, setVisible] = useState(false);
  const checkedRef = useRef(false);
  const settledRef = useRef(false);

  const settle = useCallback(() => {
    setVisible(false);
    if (settledRef.current) return;
    settledRef.current = true;
    onSettled?.();
  }, [onSettled]);

  useEffect(() => {
    if (!enabled || checkedRef.current) return;
    checkedRef.current = true;
    (async () => {
      try {
        const user = letterOpen() ? await storedUser() : null;
        if (!user?.id) { settle(); return; }
        const seen = await letterSeen(user.id);
        if (seen) settle(); // ya la abrió: los demás avisos no esperan
        const [album, profile] = await Promise.all([api.get('/weekly-cards/me'), api.get(`/player-profile/${user.id}`)]);
        const back = profile.data?.card_back;
        const content = letterFor({ sede: album.data?.sede, cards: album.data?.cards, memberSince: back?.member_since, matches: back?.matches });
        if (!content) { settle(); return; }
        setLetter({ userId: user.id, content, name: firstName(profile.data?.user?.name || user.name) });
        onAvailable?.();
        if (!seen) setVisible(true);
      } catch {
        settle(); // sin red: saldrá la próxima vez
      }
    })();
  }, [enabled, onAvailable, settle]);

  useEffect(() => { if (openSignal) setVisible(true); }, [openSignal]);

  if (!letter || !visible) return null;
  return <LetterOpening name={letter.name} letter={letter.content} onOpened={() => markLetterSeen(letter.userId)} onClose={() => { markLetterSeen(letter.userId); settle(); }} />;
}
