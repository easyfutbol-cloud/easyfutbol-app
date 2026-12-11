// Cartas de los clubes del Hall of Fame (partidos 25/50/100, goles
// 25/50/100/200, MVP 10/25/50, paradas 25/50/100): una por cada nivel al que
// ha llegado el jugador. Quien ya la tiene no recibe nada nuevo.
//
// Primero la lista de quién recibiría cuáles (no da nada):
//
//   npm run hof:clubs -- --dry-run
//
// Darlas (un aviso al móvil por jugador, aunque reciba varias):
//
//   npm run hof:clubs
//
// Un jugador suelto:
//
//   npm run hof:clubs -- --user 79 --dry-run
//
// Después, para que se den solas a quien vaya llegando, poner
// HOF_CLUB_CARDS_AUTO=1 en el .env y reiniciar (lo hace el reparto de cartas
// cada 30 minutos).
import { pool } from '../config/db.js';
import { grantClubCards } from '../services/weeklyCardService.js';

const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
};
const dryRun = process.argv.includes('--dry-run');
const userId = arg('--user') ? Number(arg('--user')) : null;

const MESSAGES = {
  preview: 'solo vista previa (--dry-run)',
  granted: 'dadas y aviso enviado',
  already: 'ya las tenía',
  no_stats: 'sin estadísticas de temporada: no se le dan',
};

async function main() {
  if (userId !== null && (!Number.isInteger(userId) || userId <= 0)) throw new Error('Uso: [--user <id>] [--dry-run]');
  const results = await grantClubCards({ apply: !dryRun, userId });
  const perCard = {};
  for (const r of results) {
    console.log(`${(r.name || '(sin nombre)').padEnd(26)} [${r.user_id}]  ${r.cards.map((c) => `${c.title} (${c.value})`).join(' · ') || '—'}  → ${MESSAGES[r.status] || r.status}`);
    for (const c of r.cards) perCard[c.title] = (perCard[c.title] || 0) + 1;
  }
  console.log(`\n${results.length} jugadores, ${Object.values(perCard).reduce((a, b) => a + b, 0)} cartas${dryRun ? ' (no se ha dado nada)' : ''}`);
  for (const [title, n] of Object.entries(perCard)) console.log(`  ${title}: ${n}`);
}

main()
  .catch((error) => { console.error(error.message || error); process.exitCode = 1; })
  .finally(() => pool.end());
