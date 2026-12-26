// Vestuario Plus: catálogo de piezas y colores, sin React, para probarlo.
// Los códigos son los mismos que valida el servidor (plusLookRules.js).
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
export const PLATE_NAMES = { fuego: 'Fuego', tormenta: 'Tormenta', focos: 'Focos', tifo: 'Tifo', olas: 'Marea', cristal: 'Cristal', orbita: 'Órbita', amatista: 'Amatista', escarcha: 'Escarcha', vendaval: 'Vendaval', aniversario: 'Aniversario', atardecer: 'Atardecer', guirnalda: 'Guirnalda' };
export const FRAME_NAMES = { llamas: 'Llamarada', rayos: 'Alto voltaje', estadio: 'Focos', orbita: 'Órbita', laurel: 'Laurel', turbina: 'Turbina', serpentina: 'Serpentina', campeon: 'Campeón' };
// Piezas del mes: solo salen en el vestuario de quien las ha ganado.
export const MONTHLY_PIECES = ['guirnalda', 'escarcha', 'serpentina', 'vendaval', 'aniversario', 'campeon', 'atardecer'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthName = (number) => MONTHS[number - 1] || '';
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const pieceName = (code) => PLATE_NAMES[code] || FRAME_NAMES[code] || '';
/** Códigos que puede elegir: los de serie y sus piezas del mes. */
export const available = (names, owned = []) => Object.entries(names).filter(([key]) => !MONTHLY_PIECES.includes(key) || owned.includes(key));
/** El conjunto con la pieza puesta, en la pintura con la que se presenta. */
export const wearPiece = (set, piece) => ({ ...set, [piece.kind]: piece.code, paint: piece.paint });
/** Días que quedan contando hoy. endsOn: 'AAAA-MM-DD'. */
export function daysLeft(endsOn, now = new Date()) {
  const [y, m, d] = String(endsOn).split('-').map(Number);
  return Math.max(1, Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000) + 1);
}
export const GOALS = {
  estallido: { name: 'Estallido', hint: 'Chispas en todas direcciones' },
  confeti: { name: 'Confeti', hint: 'Una lluvia de papeles de tu color' },
  descarga: { name: 'Descarga', hint: 'Rayos que salen de tu foto' },
};
export const COUNTERS = {
  goals: { name: 'Goles', hint: 'Los que marcas desde que lo estrenas' },
  saves: { name: 'Paradas', hint: 'Las que haces desde que lo estrenas' },
  mvp: { name: 'MVP', hint: 'Los que ganas desde que lo estrenas' },
};

export const paintFor = (key) => PAINTS[key] || PAINTS.amatista;
export const hasPlate = (look) => Boolean(look && PLATE_NAMES[look.plate]);
export const hasPlusFrame = (look) => Boolean(look && FRAME_NAMES[look.frame]);

/** Marco liso con los colores del Plus, para imágenes compartidas; si no, el canjeado. */
export function flatFrame(look, frame) {
  if (!hasPlusFrame(look)) return frame || null;
  const paint = paintFor(look.paint);
  return { colors: [paint.l, paint.m, paint.x] };
}

/** El título Plus manda sobre el de la tienda. */
export const lookTitle = (look, title) => (look?.title ? { label: look.title, color: paintFor(look.paint).l } : title || null);

/** Marcó en el partido y tiene celebración puesta. */
export const hasCelebration = (player) => Boolean(Number(player?.goals) > 0 && GOALS[player?.look?.goal]);

/** Separa a quien lleva placa (fila entera, arriba) del resto. Conserva el orden. */
export function splitByPlate(players = []) {
  return { plates: players.filter((p) => hasPlate(p.look)), rest: players.filter((p) => !hasPlate(p.look)) };
}

export const sameLook = (a, b) => ['plate', 'frame', 'paint', 'title', 'goal', 'counter'].every((key) => (a?.[key] || null) === (b?.[key] || null));
