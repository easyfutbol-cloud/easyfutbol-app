// Paso de logros a hitos: da a cada jugador los EasyPoints de los hitos que ya
// había cumplido esta temporada y le avisa una vez con el total. Repetirlo no
// duplica nada (cada hito se apunta una sola vez). Primero mira el impacto:
//
//   npm run milestones:grant -- --dry-run
//   npm run milestones:grant
import { pool } from '../config/db.js';
import { SEASON_START } from '../services/achievementCatalog.js';
import { getMilestoneProgress, milestoneCandidates } from '../services/milestonesService.js';
import { createSocialNotification } from '../services/socialService.js';

const dryRun = process.argv.includes('--dry-run');

async function main() {
  const [players] = await pool.query(
    `SELECT DISTINCT mps.user_id, u.name
     FROM match_player_stats mps
     JOIN matches m ON m.id = mps.match_id
     JOIN users u ON u.id = mps.user_id
     WHERE m.starts_at >= ?
     ORDER BY mps.user_id`,
    [SEASON_START]
  );

  const rows = [];
  for (const { user_id: userId, name } of players) {
    const candidates = milestoneCandidates(await getMilestoneProgress(pool, userId));
    if (!candidates.length) continue;
    const [existing] = await pool.query(
      `SELECT source_key FROM easypoints_ledger WHERE user_id = ? AND source_type = 'milestone'`,
      [userId]
    );
    const have = new Set(existing.map((row) => row.source_key));
    let missing = candidates.filter((item) => !have.has(item.key));
    if (!missing.length) continue;

    if (!dryRun) {
      const inserted = [];
      for (const item of missing) {
        const [result] = await pool.query(
          `INSERT IGNORE INTO easypoints_ledger (user_id, amount, source_type, source_key, description)
           VALUES (?, ?, 'milestone', ?, ?)`,
          [userId, item.amount, item.key, item.description]
        );
        if (result.affectedRows) inserted.push(item);
      }
      missing = inserted;
      if (!missing.length) continue;
    }

    const total = missing.reduce((sum, item) => sum + item.amount, 0);
    rows.push({ userId, name, count: missing.length, total });

    if (!dryRun) {
      await createSocialNotification(pool, {
        userId,
        type: 'easypoints_reward',
        entityType: 'user',
        entityId: userId,
        title: '🏅 Tus logros ahora son hitos',
        body: `Te hemos dado ${total} EasyPoints por ${missing.length === 1 ? 'el hito' : `los ${missing.length} hitos`} que ya tenías. Canjéalos por marcos y títulos.`,
        data: { type: 'easypoints_reward', screen: 'Challenges' },
        dedupeKey: `milestones-gift:${userId}`,
      }).catch((error) => console.error(`  aviso a ${userId} falló:`, error?.message || error));
    }
  }

  const totalPoints = rows.reduce((sum, row) => sum + row.total, 0);
  rows.sort((a, b) => b.total - a.total);
  console.log(`Jugadores con partidos esta temporada: ${players.length}`);
  console.log(`Jugadores que reciben EasyPoints: ${rows.length} · total ${totalPoints} EasyPoints`);
  console.log(`Media: ${rows.length ? Math.round(totalPoints / rows.length) : 0} · con 500 o más: ${rows.filter((r) => r.total >= 500).length}`);
  console.log('Los que más reciben:');
  for (const row of rows.slice(0, 15)) {
    console.log(`  ${String(row.total).padStart(5)}  ${row.count} hitos  ${row.name || '(sin nombre)'} [${row.userId}]`);
  }
  console.log(dryRun ? '\nSolo vista previa (--dry-run): no se ha dado nada.' : '\nEasyPoints dados y avisos enviados.');
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => pool.end());
