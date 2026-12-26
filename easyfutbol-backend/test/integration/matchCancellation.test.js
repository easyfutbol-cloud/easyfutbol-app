import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

const enabled = process.env.RUN_DB_INTEGRATION === '1';
const database = String(process.env.DB_NAME || '');

if (enabled && !/(^test_|_test$)/i.test(database)) {
  throw new Error('DB_NAME debe ser una base aislada cuyo nombre empiece por test_ o termine en _test');
}

describe('cancelar un partido desde el panel', { skip: !enabled }, () => {
  let pool;
  let server;
  let token;
  let matchId;
  const BUYER = 10;
  const GUEST = 11;
  const WAITING = 12;

  const total = async (userId) => {
    const [[row]] = await pool.query(
      `SELECT u.easypass_balance AS total, COALESCE(b.balance, 0) AS located
       FROM users u LEFT JOIN user_easypass_balances b ON b.user_id = u.id AND b.location_id = 1 WHERE u.id = ?`,
      [userId]
    );
    return [Number(row.total), Number(row.located)];
  };

  const call = async (method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };

  const edit = (status, extra = {}) => call('PUT', `/${matchId}`, {
    title: 'Jueves', city: 'Valladolid', field_name: '1', match_date: '2030-01-10', start_time: '20:00', end_time: '21:00',
    total_slots: 4, status, easypass_required: 1, has_aftergame: 0, time_zone: 'Europe/Madrid', ...extra,
  });

  before(async () => {
    ({ pool } = await import('../../src/config/db.js'));
    const { default: express } = await import('express');
    const { default: jwt } = await import('jsonwebtoken');
    const { default: router } = await import('../../src/routes/adminMatches.js');
    token = jwt.sign({ id: 1, role: 'admin', is_admin: 1 }, process.env.JWT_SECRET || 'dev_secret');
    const app = express();
    app.use(express.json(), router);
    await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  });

  after(async () => {
    server?.close();
    await pool?.end();
  });

  beforeEach(async () => {
    for (const table of ['match_extra_invitations', 'match_waitlist', 'easypass_transactions', 'inscriptions', 'user_easypass_balances', 'social_notifications', 'matches', 'users']) {
      await pool.query(`DELETE FROM ${table}`);
    }
    await pool.query("INSERT INTO users (id, easypass_balance, role) VALUES (1, 0, 'admin'), (?, 0, 'user'), (?, 0, 'user'), (?, 0, 'user')", [BUYER, GUEST, WAITING]);
    const [result] = await pool.query(
      `INSERT INTO matches (title, city, location_id, field_id, starts_at, duration_min, easypass_cost, capacity, spots_taken, status)
       VALUES ('Jueves', 'Valladolid', 1, 1, '2030-01-10 19:00:00', 60, 1, 4, 2, 'scheduled')`
    );
    matchId = result.insertId;
    // Quien compra dos entradas y pasa una a otra persona, y alguien en lista de espera.
    await pool.query(
      `INSERT INTO inscriptions (user_id, assigned_user_id, match_id, status, ticket_type)
       VALUES (?, NULL, ?, 'confirmed', 'white'), (?, ?, ?, 'confirmed', 'black')`,
      [BUYER, matchId, BUYER, GUEST, matchId]
    );
    await pool.query(
      `INSERT INTO match_waitlist (match_id, user_id, status, held_easypass, held_from_location, held_location_id)
       VALUES (?, ?, 'waiting', 1, 1, 1)`,
      [matchId, WAITING]
    );
    await pool.query(
      "INSERT INTO easypass_transactions (user_id, type, amount, description, event_id) VALUES (?, 'spend', -2, 'x', ?), (?, 'spend', -1, 'x', ?)",
      [BUYER, matchId, WAITING, matchId]
    );
  });

  const assertRefunded = async () => {
    assert.deepEqual(await total(BUYER), [2, 2]);
    assert.deepEqual(await total(GUEST), [0, 0]);
    assert.deepEqual(await total(WAITING), [1, 1]);
  };

  test('guardar como cancelado devuelve todo, cancela las entradas y avisa', async () => {
    const { status, data } = await edit('cancelled');
    assert.equal(status, 200);
    assert.match(data.message, /1 jugador\(es\) reembolsado/);
    await assertRefunded();
    const [[active]] = await pool.query("SELECT COUNT(*) AS n FROM inscriptions WHERE status <> 'cancelled'");
    assert.equal(Number(active.n), 0);
    const [[match]] = await pool.query('SELECT status, spots_taken FROM matches WHERE id = ?', [matchId]);
    assert.deepEqual([match.status, Number(match.spots_taken)], ['cancelled', 0]);
    const [notices] = await pool.query('SELECT user_id, body FROM social_notifications ORDER BY user_id');
    assert.deepEqual(notices.map((row) => Number(row.user_id)), [BUYER, GUEST]);
    assert.match(notices[0].body, /devuelto el EasyPass/);
    assert.doesNotMatch(notices[1].body, /devuelto/);
  });

  test('nunca devuelve dos veces: volver a guardar, reabrir, recancelar y eliminar', async () => {
    for (const status of ['cancelled', 'cancelled', 'open', 'cancelled']) {
      assert.equal((await edit(status)).status, 200);
      await assertRefunded();
    }
    assert.equal((await call('DELETE', `/${matchId}`)).status, 200);
    await assertRefunded();
  });

  test('dos cancelaciones a la vez devuelven una sola vez', async () => {
    await Promise.all([edit('cancelled'), call('PATCH', `/${matchId}/status`, { status: 'cancelled' })]);
    await assertRefunded();
  });

  test('eliminar sigue devolviendo, y editar sin cancelar no devuelve nada', async () => {
    await edit('open');
    assert.deepEqual(await total(BUYER), [0, 0]);
    const { status, data } = await call('DELETE', `/${matchId}`);
    assert.equal(status, 200, JSON.stringify(data));
    await assertRefunded();
    const [rows] = await pool.query('SELECT id FROM matches');
    assert.equal(rows.length, 0);
  });

  test('avisa de las entradas pagadas con tarjeta', async () => {
    await pool.query("UPDATE inscriptions SET stripe_session_id = 'cs_test_1' WHERE assigned_user_id IS NULL");
    assert.match((await edit('cancelled')).data.message, /1 entrada\(s\) pagada\(s\) con tarjeta/);
  });
});
