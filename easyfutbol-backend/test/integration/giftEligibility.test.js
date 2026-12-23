import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

const enabled = process.env.RUN_DB_INTEGRATION === '1';

if (enabled && !/(^test_|_test$)/i.test(String(process.env.DB_NAME || ''))) {
  throw new Error('DB_NAME debe ser una base aislada cuyo nombre empiece por test_ o termine en _test');
}

describe('regalar EasyPass exige haber jugado', { skip: !enabled }, () => {
  let pool;
  let server;
  let base;
  let headers;
  let requests = 0;
  const SENDER = 1;
  const FRIEND = 2;

  before(async () => {
    ({ pool } = await import('../../src/config/db.js'));
    const { default: express } = await import('express');
    const { default: jwt } = await import('jsonwebtoken');
    const { default: router } = await import('../../src/routes/easypass.js');
    const app = express();
    app.use(express.json());
    app.use('/api/easypass', router);
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${server.address().port}/api/easypass/me/credits/gift`;
    const token = jwt.sign({ id: SENDER }, process.env.JWT_SECRET || 'dev_secret');
    headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  });

  after(async () => {
    server?.close();
    await pool?.end();
  });

  beforeEach(async () => {
    for (const table of ['easypass_gifts', 'friendships', 'match_player_stats', 'easypass_transactions', 'inscriptions', 'user_easypass_balances', 'matches', 'users']) {
      await pool.query(`DELETE FROM ${table}`);
    }
    await pool.query("INSERT INTO users (id, name, easypass_balance) VALUES (1, 'Nueva', 1), (2, 'Amigo', 0)");
    await pool.query('INSERT INTO user_easypass_balances (user_id, location_id, balance) VALUES (1, 1, 1)');
    await pool.query("INSERT INTO friendships (user_low_id, user_high_id, requested_by, status) VALUES (1, 2, 1, 'accepted')");
  });

  async function addMatch({ hours, matchStatus = 'scheduled', status = 'confirmed', assigned = null, buyer = SENDER }) {
    const [match] = await pool.query(
      `INSERT INTO matches (title, city, location_id, starts_at, duration_min, easypass_cost, capacity, spots_taken, status)
       VALUES ('Jueves', 'Valladolid', 1, ?, 60, 1, 4, 1, ?)`,
      [new Date(Date.now() + hours * 3600000), matchStatus]
    );
    await pool.query(
      "INSERT INTO inscriptions (user_id, assigned_user_id, match_id, status, ticket_type) VALUES (?, ?, ?, ?, 'white')",
      [buyer, assigned, match.insertId, status]
    );
    return match.insertId;
  }

  async function check(expected) {
    const eligibility = await (await fetch(`${base}/eligibility`, { headers })).json();
    assert.equal(eligibility.can_gift, expected);

    requests += 1;
    const response = await fetch(base, {
      method: 'POST',
      headers,
      body: JSON.stringify({ recipient_id: FRIEND, location_id: 1, amount: 1, request_key: `gift-test-key-${requests}` }),
    });
    const body = await response.json();
    assert.equal(response.status, expected ? 201 : 403, JSON.stringify(body));
    if (!expected) assert.equal(body.code, 'GIFT_REQUIRES_MATCH');

    const [rows] = await pool.query('SELECT user_id, balance FROM user_easypass_balances ORDER BY user_id');
    const balances = Object.fromEntries(rows.map((row) => [row.user_id, Number(row.balance)]));
    assert.deepEqual(balances, expected ? { 1: 0, 2: 1 } : { 1: 1 });
  }

  test('cuenta nueva sin partidos: no puede', () => check(false));
  test('partido reservado pero aún no jugado: no puede', async () => { await addMatch({ hours: 24 }); await check(false); });
  test('reserva cancelada: no puede', async () => { await addMatch({ hours: -24, status: 'cancelled' }); await check(false); });
  test('partido cancelado: no puede', async () => { await addMatch({ hours: -24, matchStatus: 'cancelled' }); await check(false); });
  test('compró la plaza pero la usó otra persona: no puede', async () => { await addMatch({ hours: -24, assigned: FRIEND }); await check(false); });
  test('ha jugado un partido: puede', async () => { await addMatch({ hours: -24 }); await check(true); });
  test('jugó con una plaza que le pasaron: puede', async () => { await addMatch({ hours: -24, buyer: FRIEND, assigned: SENDER }); await check(true); });
  test('jugador antiguo solo con estadísticas: puede', async () => {
    await pool.query('INSERT INTO match_player_stats (match_id, user_id) VALUES (999, 1)');
    await check(true);
  });
});
