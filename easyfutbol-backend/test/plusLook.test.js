import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOOK, buildSets, counterValue, evaluateTitles, goalsByWeekday, parseLook, publicLook } from '../src/services/plusLookRules.js';
import { attachPlusLooks, getCardSignature, getSignatureSwitch, saveLocker, setSignAll, withPlusPaint } from '../src/services/plusLookService.js';

test('publicLook: conjunto de serie, piezas quitadas y códigos desconocidos', () => {
  assert.deepEqual(publicLook(null), { plate: 'amatista', frame: null, paint: 'amatista', title: 'Miembro Plus', goal: 'estallido', counter: null });
  assert.deepEqual(publicLook({ plate: null, frame: 'x', paint: 'nada', title: 'TITLE_MURO', goal: 'laser' }), { plate: null, frame: null, paint: 'amatista', title: 'El Muro', goal: null, counter: null });
});

test('goalsByWeekday usa la hora de Madrid', () => {
  // 23:30 UTC del lunes 6 de julio ya es martes en Madrid
  assert.equal(goalsByWeekday([{ starts_at: '2026-07-06T23:30:00Z', goals: 3 }, { starts_at: '2026-07-07T19:00:00Z', goals: 2 }])[2], 5);
});

test('evaluateTitles: progreso, killer más cercano y títulos de la tienda', () => {
  const titles = evaluateTitles({ goals: 31, assists: 4 }, [0, 0, 7, 0, 2, 0, 0], ['TITLE_CAPITAN', 'FRAME_FUEGO']);
  const by = Object.fromEntries(titles.map((t) => [t.code, t]));
  assert.equal(by.PLUS_MIEMBRO.unlocked, true);
  assert.equal(by.PLUS_ARTILLERO.unlocked, true);
  assert.deepEqual([by.PLUS_CEREBRO.unlocked, by.PLUS_CEREBRO.progress], [false, 4]);
  assert.deepEqual(titles.filter((t) => t.code.includes('KILLER')).map((t) => [t.label, t.unlocked]), [['Killer de los martes', false]]);
  assert.equal(by.TITLE_CAPITAN.unlocked, true);
  assert.equal(by.FRAME_FUEGO, undefined);
  const won = evaluateTitles({}, [0, 12, 10, 0, 9, 0, 0]).filter((t) => t.code.includes('KILLER'));
  assert.deepEqual(won.map((t) => t.label), ['Killer de los lunes', 'Killer de los martes']);
});

test('parseLook rechaza piezas inventadas y títulos sin ganar', () => {
  const titles = evaluateTitles({}, []);
  assert.deepEqual(parseLook({ ...DEFAULT_LOOK }, titles).look, DEFAULT_LOOK);
  assert.equal(parseLook({ plate: null, frame: null, paint: 'azul', title: null }, titles).look.plate, null);
  for (const bad of [{ plate: 'oro' }, { goal: 'laser' }, { counter: 'tarjetas' }, { counter: 'toString' }, { slot: 4 }, { slot: 'x' }]) assert.equal(parseLook(bad, titles).status, 400);
  assert.equal(parseLook({ slot: 3, counter: 'saves' }, titles).slot, 3);
  assert.equal(parseLook({ title: 'PLUS_PLANETA' }, titles).status, 403);
});

test('buildSets mezcla lo guardado con los conjuntos de serie', () => {
  assert.deepEqual([buildSets([]).active, buildSets([]).sets.map((s) => s.plate)], [1, ['amatista', 'fuego', 'orbita']]);
  const saved = buildSets([{ slot: 1, active: 0, plate: 'tifo', paint: 'azul' }, { slot: 3, active: 1, plate: null, paint: 'rosa', user_id: 9 }]);
  assert.deepEqual([saved.active, saved.sets.map((s) => s.plate)], [3, ['tifo', 'fuego', null]]);
  assert.deepEqual(saved.sets[2], { plate: null, frame: null, paint: 'rosa', title: null, goal: null, counter: null });
});

test('counterValue cuenta desde que se estrena y nunca baja de cero', () => {
  assert.deepEqual(counterValue('goals', '31', 30), { value: 1, unit: 'gol' });
  assert.deepEqual(counterValue('saves', 12, 4), { value: 8, unit: 'paradas' });
  assert.deepEqual(counterValue('mvp', 2, 3), { value: 0, unit: 'MVP' });
  assert.equal(counterValue('x', 2, 1), null);
});

test('attachPlusLooks solo viste a los Plus y nunca rompe la lista', async () => {
  const rows = () => [{ user_id: 1, is_plus: 1 }, { user_id: 2, is_plus: 0 }, { user_id: 3, is_plus: true }];
  const db = { query: async () => [[{ user_id: 1, plate: 'fuego', frame: null, paint: 'azul', title: null }]] };
  const ok = await attachPlusLooks(db, rows(), 'user_id');
  assert.deepEqual(ok.map((r) => r.look?.plate ?? null), ['fuego', null, 'amatista']);
  const failed = await attachPlusLooks({ query: async () => { throw new Error('sin tabla'); } }, rows(), 'user_id');
  assert.deepEqual(failed.map((r) => r.look), [null, null, null]);
});

test('la carta Plus lleva la pintura del conjunto puesto, sin perder sus datos', async () => {
  const db = (rows) => ({ query: async () => [rows] });
  const card = { overall: 80, plus: { since: '2026-10', tier: 3 } };
  assert.deepEqual(await withPlusPaint(db([{ paint: 'azul' }]), 1, card), { overall: 80, plus: { since: '2026-10', tier: 3, paint: 'azul' } });
  assert.equal((await withPlusPaint(db([]), 1, card)).plus.paint, 'amatista');
  assert.equal((await withPlusPaint(db([{ paint: 'inventada' }]), 1, {})).plus.paint, 'amatista');
  assert.equal(card.plus.paint, undefined);
  const { error } = console; console.error = () => {};
  try { assert.equal((await withPlusPaint({ query: async () => { throw new Error('sin tabla'); } }, 1, card)).plus.paint, 'amatista'); } finally { console.error = error; }
});

test('el interruptor del perfil solo cambia la firma, y solo a un Plus con la firma aprobada', async () => {
  const make = (plus, member = 1) => { const writes = []; return { writes, query: async (sql, params) => { if (sql.startsWith('UPDATE')) { writes.push([sql, params]); return [{}]; } return [sql.includes('card_json') ? (plus ? [{ plus }] : []) : [{ on_plus: member }]]; } }; };
  const db = make({ signature_url: '/uploads/f.png' });
  assert.deepEqual(await getSignatureSwitch(db, 1), { url: '/uploads/f.png', on: false, plus_on: true });
  assert.deepEqual(await setSignAll(db, 1, true), { url: '/uploads/f.png', on: true, plus_on: true });
  assert.equal(db.writes.length, 1);
  assert.match(db.writes[0][0], /user_weekly_cards.*sign_all/);
  assert.deepEqual(db.writes[0][1].slice(0, 3), [1, 0, 1]);
  // apagarla la quita también de la carta Plus
  assert.deepEqual(await setSignAll(db, 1, false), { url: '/uploads/f.png', on: false, plus_on: false });
  assert.deepEqual(db.writes[1][1].slice(0, 3), [0, 1, 1]);
  assert.equal((await getSignatureSwitch(make({ signature_url: '/uploads/f.png', unsigned: 1 }), 1)).plus_on, false);
  for (const other of [make({ signature_url: '/uploads/f.png' }, 0), make({ signature_pending: { url: 'x' } }), make(null)]) {
    assert.equal(await getSignatureSwitch(other, 1), null);
    await assert.rejects(setSignAll(other, 1, true), { status: 403 });
    assert.equal(other.writes.length, 0);
  }
});

test('guardar el Vestuario sin tocar la firma no la quita de la carta Plus', async () => {
  const save = async (stored, sign_all) => {
    const writes = [];
    const db = { query: async (sql) => { if (/^UPDATE user_weekly_cards/.test(sql)) writes.push(sql); return [sql.includes('AS plus') ? [{ plus: stored }] : sql.includes('on_plus') ? [{ on_plus: 1 }] : []]; } };
    await saveLocker(db, 1, { slot: 1, paint: 'azul', sign_all });
    return writes.length;
  };
  const url = { signature_url: '/uploads/f.png' };
  assert.equal(await save(url, false), 0);
  assert.equal(await save({ ...url, sign_all: 1 }, true), 0);
  assert.equal(await save(url, true), 1);
  assert.equal(await save({ ...url, sign_all: 1 }, false), 1);
});

test('la firma sale en todas las cartas solo si es Plus, está aprobada y lo ha elegido', async () => {
  const db = (plus, member = 1) => ({ query: async (sql) => [sql.includes('card_json') ? (plus ? [{ plus }] : []) : [{ on_plus: member }]] });
  const signed = { signature_url: '/uploads/f.png', sign_all: 1 };
  assert.equal(await getCardSignature(db(JSON.stringify(signed)), 1), '/uploads/f.png');
  assert.equal(await getCardSignature(db(signed, 0), 1), null);
  assert.equal(await getCardSignature(db({ ...signed, sign_all: 0 }), 1), null);
  assert.equal(await getCardSignature(db({ signature_pending: { url: '/uploads/p.png' }, sign_all: 1 }), 1), null);
  assert.equal(await getCardSignature(db(null), 1), null);
  const { error } = console; console.error = () => {};
  try { assert.equal(await getCardSignature({ query: async () => { throw new Error('x'); } }, 1), null); } finally { console.error = error; }
});
