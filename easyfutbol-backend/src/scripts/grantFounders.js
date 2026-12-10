// Carta Founders (edición especial): a quien jugó en abril de 2026 o en los 4
// primeros partidos de Asturias, con su número de fundador. Se da una sola vez
// (repetirlo no duplica ni cambia números). Primero mira la lista:
//
//   npm run founders:grant -- --dry-run
//   npm run founders:grant
import { pool } from '../config/db.js';
import { grantFounders } from '../services/weeklyCardService.js';

const dryRun = process.argv.includes('--dry-run');

async function main() {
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
