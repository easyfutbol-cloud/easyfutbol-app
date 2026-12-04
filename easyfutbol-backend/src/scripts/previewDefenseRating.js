// SOLO LECTURA. Compara la media actual de los defensas con la nueva.
//   npm run defense:preview
import 'dotenv/config';
import { pool } from '../config/db.js';
import { getDefenseIndex } from '../services/defenseService.js';
import { computePlayerCard, MIN_MATCHES_FOR_CARD } from '../services/playerCardService.js';
import { getSeasonStatsForUsers } from '../services/profileShareService.js';

try {
  const index = await getDefenseIndex(pool);
  console.log(`Partidos con marcador fiable: ${index.matches} · goles encajados de media: ${index.average.toFixed(2)}\n`);
  const [users] = await pool.query("SELECT id, name FROM users WHERE primary_position='defender'");
  const stats = await getSeasonStatsForUsers(pool, users.map((user) => user.id));
  const rows = [];
  for (const user of users) {
    const own = stats.get(user.id);
    if (!own || own.matches_played < MIN_MATCHES_FOR_CARD) continue;
    const before = computePlayerCard({ ...own, defense: null }, 'defender').overall;
    const after = computePlayerCard(own, 'defender').overall;
    rows.push({
      jugador: `${user.name} (#${user.id})`, partidos: own.matches_played,
      con_marcador: own.defense?.matches || 0,
      encaja: own.defense ? Number((own.defense.conceded / own.defense.matches).toFixed(2)) : '-',
      antes: before, ahora: after, cambio: after - before,
    });
  }
  console.table(rows.sort((a, b) => b.cambio - a.cambio));
  const up = rows.filter((row) => row.cambio > 0).length;
  const down = rows.filter((row) => row.cambio < 0).length;
  console.log(`Suben ${up} · bajan ${down} · igual ${rows.length - up - down}`);
} finally {
  await pool.end();
}
