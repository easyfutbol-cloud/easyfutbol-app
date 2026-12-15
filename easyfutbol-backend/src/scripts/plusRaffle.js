// Sorteo Plus a mano. Por defecto solo enseña quién entraría este mes (no guarda nada).
//   npm run plus:raffle              → quién entra en el sorteo de este mes
//   npm run plus:raffle -- --draw    → sortear ya (aunque no sea día 25), si este mes no está hecho
// El sorteo normal lo hace solo el servidor cada día 25 a las 16:00 (Madrid).
import 'dotenv/config';
import { pool } from '../config/db.js';
import { runPlusRaffle } from '../services/plusRaffleService.js';

const draw = process.argv.includes('--draw');
try {
  const result = await runPlusRaffle({ apply: draw, force: true });
  if (result.status === 'already_drawn') console.log(`El sorteo de ${result.month} ya está hecho.`);
  else if (result.status === 'preview') {
    console.log(`Sorteo ${result.month} — si fuera ahora entrarían ${result.eligible.length} Plus (Plus sin cortes desde el 20 a las 16:00, sin admins):`);
    result.eligible.forEach((e) => console.log(`  ${e.user_id}\t${e.name}\tsede ${e.location_id}`));
    console.log('\nNo se ha sorteado nada. Para sortear ya: npm run plus:raffle -- --draw');
  } else {
    console.log(`Sorteo ${result.month} hecho entre ${result.eligible} Plus. Ganadores:`);
    result.winners.forEach((w) => console.log(`  ${w.user_id}\t${w.name}\tsede ${w.location_id}`));
  }
} catch (error) {
  console.error(error?.message || error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
