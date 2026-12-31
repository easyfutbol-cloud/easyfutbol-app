// Carta Nicaragua (edición especial de grupo). La lista de jugadores la decide
// el admin; repetirlo no duplica cartas ni avisos.
//
// 1) Buscar el id de cada jugador por su nombre (no cambia nada):
//      npm run nicaragua:grant -- --find "carlos"
// 2) Ver a quién se le daría, con sus partidos y el primero que jugó:
//      npm run nicaragua:grant -- --users 12,45,99 --dry-run
// 3) Darla (con aviso en el móvil):
//      npm run nicaragua:grant -- --users 12,45,99
//
// Quitarla si se dio por error (sin aviso):
//      npm run nicaragua:grant -- --revoke 45 --dry-run
//      npm run nicaragua:grant -- --revoke 45
import { pool } from '../config/db.js';
import { grantNicaraguaTo, revokeNicaraguaFrom } from '../services/weeklyCardService.js';

const args = process.argv.slice(2);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] || '' : null);
const dryRun = args.includes('--dry-run');

const MESSAGES = {
  no_user: 'ese usuario no existe',
  already: 'ya tiene la carta',
  no_stats: 'no tiene estadísticas de ningún partido: no se le da',
  preview: 'se le daría',
  granted: 'carta dada',
  not_owned: 'no tiene la carta',
  preview_revoke: 'se le quitaría',
  revoked: 'carta quitada',
};
const USAGE = 'Uso: --find "nombre"  ó  --users 12,45 [--dry-run]  ó  --revoke 45 [--dry-run]';

function ids(text) {
  const list = String(text).split(',').map((x) => x.trim());
  if (!list.every((x) => /^[1-9]\d*$/.test(x))) throw new Error(`Lista de ids no válida: "${text}". ${USAGE}`);
  return [...new Set(list.map(Number))];
}

async function find(text) {
  if (text.trim().length < 2) throw new Error(USAGE);
  const like = `%${text.trim().replace(/[\\%_]/g, '\\$&')}%`;
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.nickname, COUNT(DISTINCT m.id) AS matches, DATE_FORMAT(MIN(m.starts_at), '%Y-%m-%d') AS first_match
       FROM users u
       LEFT JOIN match_player_stats mps ON mps.user_id = u.id
       LEFT JOIN matches m ON m.id = mps.match_id AND COALESCE(m.status, '') <> 'cancelled' AND m.starts_at < UTC_TIMESTAMP()
      WHERE u.name LIKE ? OR u.nickname LIKE ?
      GROUP BY u.id, u.name, u.nickname ORDER BY matches DESC, u.id LIMIT 30`,
    [like, like]
  );
  for (const r of rows) console.log(`[${r.id}]  ${r.name || '(sin nombre)'}${r.nickname ? ` (${r.nickname})` : ''}  ${r.matches} partidos${r.first_match ? `, el primero ${r.first_match}` : ''}`);
  console.log(rows.length ? `${rows.length} resultado(s)${rows.length === 30 ? ' (hay más: afina el nombre)' : ''}` : 'Nadie con ese nombre');
}

async function main() {
  const [search, users, revoke] = [value('--find'), value('--users'), value('--revoke')];
  if ([search, users, revoke].filter((x) => x !== null).length !== 1) throw new Error(USAGE);
  if (search !== null) return find(search);
  const counts = {};
  for (const id of ids(users ?? revoke)) {
    const r = users !== null ? await grantNicaraguaTo(id, { apply: !dryRun }) : await revokeNicaraguaFrom(id, { apply: !dryRun });
    counts[r.status] = (counts[r.status] || 0) + 1;
    console.log(`[${id}]  ${r.name || ''}  ${r.first_match ? `${r.sede} · ${r.matches} partidos, el primero ${r.first_match}  ` : ''}→ ${MESSAGES[r.status] || r.status}`);
  }
  console.log(`\nResumen: ${Object.entries(counts).map(([k, n]) => `${n} ${MESSAGES[k]}`).join(' · ')}`);
  if (dryRun) console.log('Simulacro (--dry-run): no se ha cambiado nada.');
}

main()
  .catch((error) => { console.error(error.message || error); process.exitCode = 1; })
  .finally(() => pool.end());
