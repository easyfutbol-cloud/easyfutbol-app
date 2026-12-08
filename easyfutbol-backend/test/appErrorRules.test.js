import assert from 'node:assert/strict';
import test from 'node:test';

import { errorFingerprint, normalizeErrorReport, normalizeMessageForGrouping, topStackFrame } from '../src/services/appErrorRules.js';

test('un informe sin mensaje no se guarda', () => {
  assert.equal(normalizeErrorReport({ name: 'Error' }), null);
  assert.equal(normalizeErrorReport({ message: '   ' }), null);
});

test('recorta los campos largos y filtra la plataforma', () => {
  const report = normalizeErrorReport({ message: 'x'.repeat(900), stack: 'y'.repeat(9000), platform: 'Windows', isFatal: true });
  assert.equal(report.message.length, 500);
  assert.equal(report.stack.length, 8000);
  assert.equal(report.platform, null);
  assert.equal(report.is_fatal, 1);
  assert.equal(report.source, 'app');
  assert.equal(normalizeErrorReport({ message: 'a', platform: 'IOS' }).platform, 'ios');
});

test('el mismo fallo con ids distintos se agrupa junto', () => {
  const a = normalizeErrorReport({ name: 'TypeError', message: "Cannot read property 'id' of match 1234", stack: 'TypeError: x\n    at MatchScreen (index.bundle:10:20)' });
  const b = normalizeErrorReport({ name: 'TypeError', message: "Cannot read property 'id' of match 98", stack: 'TypeError: x\n    at MatchScreen (index.bundle:99:3)' });
  assert.equal(errorFingerprint(a), errorFingerprint(b));
});

test('fallos en sitios distintos son grupos distintos', () => {
  const a = normalizeErrorReport({ message: 'boom', stack: 'at MatchScreen (x:1:1)' });
  const b = normalizeErrorReport({ message: 'boom', stack: 'at ProfileScreen (x:1:1)' });
  assert.notEqual(errorFingerprint(a), errorFingerprint(b));
});

test('la app y el servidor no se mezclan', () => {
  const app = normalizeErrorReport({ message: 'boom' });
  const server = normalizeErrorReport({ message: 'boom' }, { source: 'server' });
  assert.notEqual(errorFingerprint(app), errorFingerprint(server));
});

test('normaliza urls, uuids y números', () => {
  assert.equal(normalizeMessageForGrouping('GET https://api.x/y/12 falló 500 para 123e4567-e89b-12d3-a456-426614174000'), 'GET <url> falló <n> para <uuid>');
  assert.equal(topStackFrame('Error: a\n  at foo (file.js:10:2)'), 'at foo (file.js');
  assert.equal(topStackFrame('render@http://localhost/index.bundle?platform=ios:5:3'), 'render@http://localhost/index.bundle');
});
