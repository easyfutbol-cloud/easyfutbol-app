// Carga los datos de una pantalla cada vez que se enfoca, pero cuando ya ha
// terminado la animación de entrada: si las peticiones llegan a mitad de la
// transición, cada respuesta vuelve a dibujar la pantalla y el cambio de
// pestaña da tirones.
import { useCallback, useRef } from 'react';
import { InteractionManager } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

export default function useFocusLoad(load) {
  useFocusEffect(useCallback(() => {
    const task = InteractionManager.runAfterInteractions(() => { load(); });
    return () => task.cancel();
  }, [load]));
}

/**
 * Para pantallas que cargan al montarse: al volver a ellas (las pestañas ya
 * no se vuelven a montar) recarga en silencio, tras la animación y como mucho
 * una vez cada `minGapMs`. La primera vez no hace nada: ya cargó al montarse.
 */
export function useRefocusLoad(load, minGapMs = 20000) {
  const last = useRef(null);
  useFocusEffect(useCallback(() => {
    if (last.current === null) { last.current = Date.now(); return undefined; }
    if (Date.now() - last.current < minGapMs) return undefined;
    const task = InteractionManager.runAfterInteractions(() => { last.current = Date.now(); load(); });
    return () => task.cancel();
  }, [load, minGapMs]));
}
