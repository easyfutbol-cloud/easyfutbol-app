import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

const enabled = process.env.RUN_DB_INTEGRATION === '1';

if (enabled && !/(^test_|_test$)/i.test(String(process.env.DB_NAME || ''))) {
  throw new Error('DB_NAME debe ser una base aislada cuyo nombre empiece por test_ o termine en _test');
}

describe('el EasyPass de primera compra es personal', { skip: !enabled }, () => {
  const BUYER = 1;
  const FRIEND = 2;
  const HOUR = 3600000;
  let pool; let server; let base; let jwt; let n = 0;

  before(async () => {
    process.env.STRIPE_SECRET_KEY ||= 'sk_test_x';
    ({ pool } = await import('../../src/config/db.js'));
    ({ default: jwt } = await import('jsonwebtoken'));
    const { default: express } = await import('express');
    const { default: easypass } = await import('../../src/routes/easypass.js');
    const { default: inscriptions } = await import('../../src/routes/inscriptions.js');
    const app = express();
    app.use(express.json());
    app.use('/api/easypass', easypass);
    app.use('/api', inscriptions);
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => { server?.close(); await pool?.end(); });

  beforeEach(async () => {
    for (const table of ['easypass_first_pack_discounts', 'easypass_gifts', 'friendships', 'match_player_stats', 'easypass_transactions', 'inscriptions', 'user_easypass_balances', 'matches', 'users']) {
      await pool.query(`DELETE FROM ${table}`);
    }
    await pool.query("INSERT INTO users (id, name, easypass_balance) VALUES (1, 'Compra', 0), (2, 'Amigo', 0)");
    await pool.query("INSERT INTO friendships (user_low_id, user_high_id, requested_by, status) VALUES (1, 2, 1, 'accepted')");
    // Ya jugó hace tiempo: puede regalar, así solo se mide la regla del EasyPass personal.
    await seat({ hours: -240, bookedHoursAgo: 300 });
    // Compra al 50 % hace 5 horas en la sede 1.
    await pool.query("INSERT INTO easypass_first_pack_discounts VALUES (1, 'cs_1', 'used', NOW(), NOW() - INTERVAL 5 HOUR)");
    await pool.query("INSERT INTO easypass_transactions (user_id, type, amount, pack_id, payment_reference, created_at) VALUES (1, 'purchase', 1, 1, 'cs_1', NOW())");
  });

  async function call(user, method, path, body) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ id: user }, process.env.JWT_SECRET || 'dev_secret')}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  }
  const gift = (amount = 1, location = 1) => call(BUYER, 'POST', '/easypass/me/credits/gift', { recipient_id: FRIEND, location_id: location, amount, request_key: `personal-key-${n += 1}` });
  const claim = (token, user = FRIEND) => call(user, 'POST', `/inscriptions/claim/${token}`);
  const preview = (token, user) => call(user, 'GET', `/inscriptions/claim/${token}`);

  async function balance(amount, location = 1) {
    await pool.query('INSERT INTO user_easypass_balances VALUES (1, ?, ?)', [location, amount]);
    await pool.query('UPDATE users SET easypass_balance = easypass_balance + ? WHERE id = 1', [amount]);
  }

  async function seat({ hours = 24, bookedHoursAgo = 1, status = 'confirmed', location = 1, stripe = null } = {}) {
    const token = `token-${n += 1}`;
    const [match] = await pool.query(
      "INSERT INTO matches (title, city, location_id, starts_at, status) VALUES ('P', 'Valladolid', ?, ?, 'scheduled')",
      [location, new Date(Date.now() + hours * HOUR)]
    );
    await pool.query(
      `INSERT INTO inscriptions (user_id, match_id, status, ticket_type, claim_token, stripe_session_id, created_at)
       VALUES (1, ?, ?, 'white', ?, ?, NOW() - INTERVAL ? HOUR)`,
      [match.insertId, status, token, stripe, bookedHoursAgo]
    );
    return token;
  }

  test('solo tiene el rebajado: no se regala', async () => {
    await balance(1);
    const result = await gift();
    assert.equal(result.status, 403);
    assert.equal(result.body.code, 'PERSONAL_EASYPASS');
    const eligibility = await call(BUYER, 'GET', '/easypass/me/credits/gift/eligibility?location_id=1');
    assert.equal(eligibility.body.reserved, 1);
  });

  test('con 3 en saldo regala 2, pero no los 3', async () => {
    await balance(3);
    assert.equal((await gift(3)).status, 403);
    assert.equal((await gift(2)).status, 201);
    assert.equal((await gift(1)).status, 403);
  });

  test('los de otra sede sí se regalan', async () => {
    await balance(1, 2);
    assert.equal((await gift(1, 2)).status, 201);
  });

  test('plaza reservada con el rebajado: nadie más la reclama, su dueño sí', async () => {
    const token = await seat();
    assert.equal((await claim(token)).status, 403);
    assert.equal((await preview(token, FRIEND)).body.code, 'PERSONAL_EASYPASS');
    assert.equal((await preview(token, BUYER)).body.can_share, false);
    assert.equal((await claim(token, BUYER)).status, 200);
  });

  test('dos plazas: pasa una y se queda la otra', async () => {
    const first = await seat();
    const second = await seat();
    assert.equal((await claim(first)).status, 200);
    assert.equal((await claim(second)).status, 403);
  });

  test('dos enlaces a la vez: solo entra uno', async () => {
    const tokens = [await seat(), await seat()];
    const results = await Promise.all(tokens.map((token) => claim(token)));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 403]);
  });

  test('regalo y enlace a la vez: solo entra uno', async () => {
    for (let i = 0; i < 5; i += 1) {
      await pool.query('DELETE FROM user_easypass_balances');
      await pool.query("UPDATE inscriptions SET status = 'cancelled' WHERE created_at > NOW() - INTERVAL 5 HOUR");
      await balance(1);
      const token = await seat();
      const statuses = (await Promise.all([gift(), claim(token)])).map((r) => r.status);
      assert.equal(statuses.filter((s) => s < 300).length, 1, statuses.join());
    }
  });

  test('el enlace no se puede reclamar tras el partido para saltarse la regla', async () => {
    assert.equal((await claim(await seat({ hours: -2 }))).status, 403);
  });

  test('cuando ya lo ha jugado, regala y comparte sin límite', async () => {
    await seat({ hours: -2 });
    await balance(1);
    assert.equal((await gift()).status, 201);
    assert.equal((await claim(await seat())).status, 200);
  });

  test('la plaza cancelada no cuenta como jugada', async () => {
    await seat({ hours: -2, status: 'cancelled' });
    await balance(1);
    assert.equal((await gift()).status, 403);
  });

  test('plazas de antes de la compra o pagadas con tarjeta se comparten', async () => {
    assert.equal((await claim(await seat({ bookedHoursAgo: 48 }))).status, 200);
    assert.equal((await claim(await seat({ stripe: 'cs_card' }))).status, 200);
  });

  test('quien no usó el descuento no tiene límites', async () => {
    await pool.query('DELETE FROM easypass_first_pack_discounts');
    await balance(1);
    assert.equal((await gift()).status, 201);
    assert.equal((await claim(await seat())).status, 200);
  });
});
