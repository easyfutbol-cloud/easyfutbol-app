import assert from 'node:assert/strict';
import test from 'node:test';

import { describeLostPayment, expectedGrantForSession, findLostPayments } from '../src/services/paymentReconciliationService.js';

const NOW = new Date('2026-12-08T12:00:00Z');
const hoursAgo = (h) => Math.floor(NOW.getTime() / 1000) - h * 3600;
const session = (over = {}) => ({
  id: 'cs_pack_1', status: 'complete', payment_status: 'paid', created: hoursAgo(2),
  amount_total: 2700, currency: 'eur', metadata: { kind: 'easypass_pack', userId: '1527', packId: '4' }, ...over,
});

test('un pack pagado espera un movimiento con el id de la sesión', () => {
  assert.deepEqual(expectedGrantForSession(session()), { kind: 'pack', userId: 1527, packId: 4, references: ['cs_pack_1'] });
});

test('Plus y suscripciones esperan la referencia que escribe el webhook', () => {
  assert.deepEqual(expectedGrantForSession(session({ id: 'cs_p', metadata: { kind: 'easyfutbol_plus', userId: '9' } })).references, ['plus_checkout:cs_p']);
  assert.deepEqual(expectedGrantForSession(session({ id: 'cs_s', metadata: { kind: 'easyfutbol_subscription', userId: '9' } })).references, ['subscription_checkout:cs_s']);
});

test('sesiones sin pagar, abiertas o ajenas no cuentan', () => {
  assert.equal(expectedGrantForSession(session({ payment_status: 'unpaid' })), null);
  assert.equal(expectedGrantForSession(session({ status: 'open' })), null);
  assert.equal(expectedGrantForSession(session({ metadata: {} })), null);
});

test('metadatos antiguos con snake_case también se reconocen', () => {
  const expected = expectedGrantForSession(session({ metadata: { purchase_type: 'pack', user_id: '3', pack_id: '7' } }));
  assert.equal(expected.packId, 7);
  assert.equal(expected.userId, 3);
});

test('detecta el pago cobrado sin EasyPass y no el concedido', () => {
  const lost = findLostPayments(
    [session({ id: 'cs_ok' }), session({ id: 'cs_lost' })],
    ['cs_ok'],
    { now: NOW },
  );
  assert.equal(lost.length, 1);
  assert.equal(lost[0].sessionId, 'cs_lost');
  assert.equal(lost[0].userId, 1527);
  assert.equal(lost[0].amountCents, 2700);
});

test('deja margen para que Stripe reintente el webhook antes de avisar', () => {
  const recent = session({ id: 'cs_new', created: Math.floor(NOW.getTime() / 1000) - 10 * 60 });
  assert.equal(findLostPayments([recent], [], { now: NOW, graceMinutes: 30 }).length, 0);
  assert.equal(findLostPayments([recent], [], { now: NOW, graceMinutes: 0 }).length, 1);
});

test('el texto del aviso es legible', () => {
  const [lost] = findLostPayments([session()], [], { now: NOW });
  assert.equal(describeLostPayment(lost), 'pack #4 · usuario 1527 · 27,00 € · cs_pack_1');
});
