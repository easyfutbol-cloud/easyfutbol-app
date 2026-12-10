// Carta Founders (edición especial): a quien jugó en abril de 2026 o en los 4
// primeros partidos de Asturias, con su número de fundador. Se da una sola vez
// (repetirlo no duplica ni cambia números). Primero mira la lista:
//
//   npm run founders:grant -- --dry-run
//   npm run founders:grant
//
// A mano, para un jugador concreto que no entra por la regla (siguiente número libre):
//
//   npm run founders:grant -- --user 199 --dry-run
//   npm run founders:grant -- --user 199
import { pool } from '../config/db.js';
import { grantFounderTo, grantFounders } from '../services/weeklyCardService.js';

const dryRun = process.argv.includes('--dry-run');
const userArg = process.argv.indexOf('--user');
const onlyUser = userArg >= 0 ? Number(process.argv[userArg + 1]) : null;

const MESSAGES = {
  no_user: 'ese usuario no existe',
  already: 'ya tiene la carta Founders',
  no_stats: 'no tiene estadísticas de ningún partido: no se le da',
  preview: 'solo vista previa (--dry-run): no se ha dado nada',
  granted: 'carta dada y aviso enviado',
};

async function main() {
  if (onlyUser !== null) {
    if (!Number.isInteger(onlyUser) || onlyUser <= 0) throw new Error('Uso: --user <id>');
    const r = await grantFounderTo(onlyUser, { apply: !dryRun });
    console.log(`${r.name || '(sin nombre)'} [${r.user_id}]  Nº ${r.founder_no ?? '-'}${r.founders_total ? `/${r.founders_total}` : ''}  ${r.sede || ''}${r.in_rule === false ? '  (fuera de la regla, a mano)' : ''}`);
    console.log(`→ ${MESSAGES[r.status] || r.status}`);
    return;
  }
  const result = await grantFounders({ apply: !dryRun });
  const bySede = result.founders.reduce((acc, f) => ({ ...acc, [f.sede]: (acc[f.sede] || 0) + 1 }), {});
  console.log(`Primeros partidos de Asturias: ${result.asturias_match_ids.join(', ') || 'ninguno'}`);
  console.log(`Fundadores: ${result.founders.length} (${Object.entries(bySede).map(([s, n]) => `${s} ${n}`).join(', ')})`);
  for (const f of result.founders) {
    console.log(`  Nº ${String(f.founder_no).padStart(3)}  ${f.name || '(sin nombre)'} [${f.user_id}]  ${f.sede}  partido ${f.first_match_id}`);
  }
  if (dryRun) {
    console.log('\nSolo lista (--dry-run): no se ha dado ninguna carta.');
  } else {
    console.log(`\nCartas dadas ahora: ${result.granted}${result.skipped.length ? ` · sin estadísticas (no se les da): ${result.skipped.join(', ')}` : ''}`);
  }
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => pool.end());
