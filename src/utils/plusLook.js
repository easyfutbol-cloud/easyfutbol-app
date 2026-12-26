// Vestuario Plus: el color y el marco del socio, sin React, para probarlo.
// Los códigos son de los que valida el servidor (plusLookRules.js).
// Pintura: d fondo, x sombra, m color, l luz.
export const PAINTS = {
  naranja: { name: 'Naranja', d: '#1c0a03', x: '#8f2700', m: '#ff5a00', l: '#ffc07a' },
  carmesi: { name: 'Carmesí', d: '#1d0408', x: '#7c0b22', m: '#ee2440', l: '#ff9ea2' },
  rosa: { name: 'Rosa', d: '#1f0517', x: '#84134f', m: '#f5409f', l: '#ffb8dd' },
  amatista: { name: 'Amatista', d: '#160b25', x: '#472a78', m: '#8f63d6', l: '#ede6fa' },
  azul: { name: 'Eléctrico', d: '#040d28', x: '#12338c', m: '#2b6bff', l: '#a9d3ff' },
  hielo: { name: 'Hielo', d: '#041a24', x: '#0c5673', m: '#22b8dd', l: '#d5f7ff' },
  verde: { name: 'Césped', d: '#04190e', x: '#0c5c36', m: '#1fb866', l: '#b9f7c9' },
  titanio: { name: 'Titanio', d: '#101216', x: '#474e5a', m: '#9aa3b0', l: '#ffffff' },
};
// El servidor admite más marcos; los que no están aquí se ven como "sin marco".
export const FRAME_NAMES = { laurel: 'Laurel', llamas: 'Llamarada', rayos: 'Alto voltaje', orbita: 'Órbita' };

export const paintFor = (key) => PAINTS[key] || PAINTS.amatista;
export const hasPlusFrame = (look) => Boolean(look && FRAME_NAMES[look.frame]);

/** Marco liso con los colores del Plus, para imágenes compartidas; si no, el canjeado. */
export function flatFrame(look, frame) {
  if (!hasPlusFrame(look)) return frame || null;
  const paint = paintFor(look.paint);
  return { colors: [paint.l, paint.m, paint.x] };
}
