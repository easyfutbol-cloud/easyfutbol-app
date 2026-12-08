import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activationWindow, buildSurveyResults, getSurveyDefinition, isInSurveyAudience, isSurveyOpen,
  madridDay, parseSurveyAnswers, surveyResultsToCsv,
} from '../src/services/surveyRules.js';

const survey = getSurveyDefinition('comunidad_vll_2026');
const now = new Date('2026-12-10T12:00:00Z');

test('la encuesta solo está abierta si está activa y dentro de fechas', () => {
  assert.equal(isSurveyOpen(null, now), false);
  assert.equal(isSurveyOpen({ is_active: 0 }, now), false);
  assert.equal(isSurveyOpen({ is_active: 1 }, now), true);
  assert.equal(isSurveyOpen({ is_active: 1, starts_at: '2026-12-11T00:00:00Z' }, now), false);
  assert.equal(isSurveyOpen({ is_active: 1, ends_at: '2026-12-10T12:00:00Z' }, now), false);
  assert.equal(isSurveyOpen({ is_active: 1, starts_at: '2026-12-09T00:00:00Z', ends_at: '2026-12-12T00:00:00Z' }, now), true);
});

test('activar abre una ventana de 72 horas por defecto', () => {
  const { startsAt, endsAt } = activationWindow(now);
  assert.equal(startsAt.getTime(), now.getTime());
  assert.equal(endsAt.getTime() - startsAt.getTime(), 72 * 60 * 60 * 1000);
  assert.equal(activationWindow(now, 24).endsAt.toISOString(), '2026-12-11T12:00:00.000Z');
  assert.equal(activationWindow(now, -5).endsAt.getTime() - now.getTime(), 72 * 60 * 60 * 1000);
  assert.equal(activationWindow(now, 'x').endsAt.getTime() - now.getTime(), 72 * 60 * 60 * 1000);
  // Sin milisegundos, para que MySQL no redondee el inicio hacia el futuro.
  const withMs = new Date('2026-12-10T12:00:00.700Z');
  assert.equal(activationWindow(withMs).startsAt.toISOString(), '2026-12-10T12:00:00.000Z');
  assert.ok(activationWindow(withMs).startsAt.getTime() <= withMs.getTime());
});

test('solo la ven jugadores con Valladolid como sede elegida', () => {
  assert.equal(isInSurveyAudience('valladolid', 'valladolid'), true);
  assert.equal(isInSurveyAudience(' Valladolid ', 'valladolid'), true);
  assert.equal(isInSurveyAudience('asturias', 'valladolid'), false);
  assert.equal(isInSurveyAudience(null, 'valladolid'), false);
  assert.equal(isInSurveyAudience('', 'valladolid'), false);
});

test('las respuestas tienen que ser opciones válidas de las dos preguntas', () => {
  assert.deepEqual(parseSurveyAnswers(survey, { aficion: 'socio', estadio: '6_mas' }), { q1: 'socio', q2: '6_mas' });
  assert.equal(parseSurveyAnswers(survey, { aficion: 'socio' }), null);
  assert.equal(parseSurveyAnswers(survey, { aficion: 'otra', estadio: 'ninguna' }), null);
  assert.equal(parseSurveyAnswers(survey, { aficion: 'no', estadio: '__proto__' }), null);
  assert.equal(parseSurveyAnswers(survey, null), null);
  assert.equal(getSurveyDefinition('toString'), null);
});

test('la fecha guardada es solo el día en hora de Madrid', () => {
  assert.equal(madridDay(new Date('2026-12-10T23:30:00Z')), '2026-12-11');
  assert.equal(madridDay(new Date('2026-12-10T12:00:00Z')), '2026-12-10');
});

test('recuento por pregunta y cruce de las dos', () => {
  const results = buildSurveyResults(survey, [
    { q1_option: 'socio', q2_option: '6_mas', responses: 3 },
    { q1_option: 'aficionado', q2_option: 'ninguna', responses: 2 },
    { q1_option: 'no', q2_option: 'ninguna', responses: 5 },
    { q1_option: 'desconocida', q2_option: 'ninguna', responses: 9 },
  ]);
  assert.equal(results.total, 10);
  const [aficion, estadio] = results.questions;
  assert.deepEqual(aficion.options.map((o) => o.count), [3, 2, 0, 5]);
  assert.deepEqual(estadio.options.map((o) => o.count), [7, 0, 0, 3]);
  assert.equal(aficion.options[3].pct, 50);
  // Aficionados no socios que no han ido nunca al estadio.
  assert.equal(results.cross.cells[1][0], 2);
  assert.equal(results.cross.cells[0][3], 3);
});

test('sin respuestas todo sale a cero', () => {
  const results = buildSurveyResults(survey, []);
  assert.equal(results.total, 0);
  assert.ok(results.questions.every((q) => q.options.every((o) => o.count === 0 && o.pct === 0)));
});

test('el CSV tiene una fila por combinación de respuestas', () => {
  const results = buildSurveyResults(survey, [{ q1_option: 'socio', q2_option: '1_2', responses: 4 }]);
  const lines = surveyResultsToCsv(survey, results).trim().split('\n');
  assert.equal(lines.length, 1 + 16);
  assert.ok(lines.includes('"Sí, soy socio o abonado",1 o 2,4') || lines.includes('Sí, soy socio o abonado,1 o 2,4'));
});
