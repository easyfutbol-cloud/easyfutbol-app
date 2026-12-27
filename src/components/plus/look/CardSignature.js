// Firma del socio Plus en el sitio del nombre de una carta (lienzo 200 de ancho).
// framed: con marco Plus baja un poco, para no pisarlo.
// Si la imagen no carga, se ve `children`: el nombre de siempre.
import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { resolveSocialAvatarUrl } from '../../social/SocialComponents';

// Las firmas de bolígrafo fino casi desaparecen a este tamaño: se pinta la
// misma imagen varias veces, apenas desplazada, y el trazo queda más grueso.
const BOLD = 0.45;
const COPIES = [[0, 0], [BOLD, 0], [-BOLD, 0], [0, BOLD], [0, -BOLD]];

export default function CardSignature({ uri, name, u, framed = false, color = '#ffffff', children }) {
  const [failed, setFailed] = useState(null);
  if (failed === uri) return children;
  const source = { uri: resolveSocialAvatarUrl(uri) };
  return (
    <View
      pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel={`Firma de ${name || 'jugador'}`}
      style={{ position: 'absolute', left: 8 * u, top: (framed ? 123 : 117) * u, width: 184 * u, height: (framed ? 30 : 36) * u, transform: [{ rotate: '-3deg' }] }}
    >
      {COPIES.map(([x, y], i) => (
        <Image
          key={i} source={source} resizeMode="contain" tintColor={color} onError={i === 0 ? () => setFailed(uri) : undefined}
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', transform: [{ translateX: x * u }, { translateY: y * u }] }, i === 0 && styles.shadow]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { shadowColor: '#000', shadowOpacity: 0.9, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
});
