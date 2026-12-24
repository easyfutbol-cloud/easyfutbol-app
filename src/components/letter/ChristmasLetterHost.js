import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { storedUser } from '../../utils/cardPacks';
import { firstName, letterFor, letterOpen, letterSeen, markLetterSeen } from '../../utils/christmasLetter';
import LetterOpening from './LetterOpening';

// Se monta en la portada. Una vez abierta no vuelve a salir; si se cierra el
// sobre sin abrirlo, espera a la próxima vez que se entre en la app.
export default function ChristmasLetterHost({ enabled, onSettled }) {
  const [letter, setLetter] = useState(null); // { userId, name, content }
  const checkedRef = useRef(false);
  const settledRef = useRef(false);

  const settle = useCallback(() => {
    setLetter(null);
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
        if (!user?.id || await letterSeen(user.id)) { settle(); return; }
        const [album, profile] = await Promise.all([api.get('/weekly-cards/me'), api.get(`/player-profile/${user.id}`)]);
        const back = profile.data?.card_back;
        const content = letterFor({ sede: album.data?.sede, cards: album.data?.cards, memberSince: back?.member_since, matches: back?.matches });
        if (!content) { settle(); return; }
        setLetter({ userId: user.id, content, name: firstName(profile.data?.user?.name || user.name) });
      } catch {
        settle(); // sin red: saldrá la próxima vez
      }
    })();
  }, [enabled, settle]);

  if (!letter) return null;
  return <LetterOpening name={letter.name} letter={letter.content} onOpened={() => markLetterSeen(letter.userId)} onClose={settle} />;
}
