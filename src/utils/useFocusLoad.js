// Carga los datos de una pantalla cada vez que se enfoca, pero cuando ya ha
// terminado la animación de entrada: si las peticiones llegan a mitad de la
// transición, cada respuesta vuelve a dibujar la pantalla y el cambio de
// pestaña da tirones.
import { useCallback } from 'react';
import { InteractionManager } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

export default function useFocusLoad(load) {
  useFocusEffect(useCallback(() => {
    const task = InteractionManager.runAfterInteractions(() => { load(); });
    return () => task.cancel();
  }, [load]));
}
