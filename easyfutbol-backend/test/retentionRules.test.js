import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFriendJoinedMessage,
  buildIdleBalanceMessage,
  buildReactivationMessage,
  buildRepeatSuffix,
  buildSlotAlertMessage,
  daysSince,
  favoriteSlot,
  formatMatchWhen,
  groupMatchReviews,
  isSystematicReviewer,
  organizerRatingCounts,
  isSameSlot,
  isSendingHour,
  madridSlot,
  reactivationStage,
} from '../src/services/retentionRules.js';

// 2026-10-29 es jueves. En octubre-noviembre Madrid está en UTC+1 desde el 25/10.
const THURSDAY_21 = '2026-10-29T20:00:00Z';

test('madridSlot da el día (0 = lunes) y el minuto en hora de Madrid', () => {
  assert.deepEqual(madridSlot(THURSDAY_21), { weekday: 3, minutes: 21 * 60 });
  // Domingo 23:30 UTC ya es lunes 00:30 en Madrid.
  assert.deepEqual(madridSlot('2026-11-01T23:30:00Z'), { weekday: 0, minutes: 30 });
});

test('isSameSlot acepta el mismo día con menos de una hora de diferencia', () => {
  assert.equal(isSameSlot(THURSDAY_21, '2026-11-05T20:30:00Z'), true); // jueves 21:30
  assert.equal(isSameSlot(THURSDAY_21, '2026-11-05T21:30:00Z'), false); // jueves 22:30
  assert.equal(isSameSlot(THURSDAY_21, '2026-11-06T20:00:00Z'), false); // viernes
  // Cambio de hora: 21:00 en verano (UTC+2) y en invierno (UTC+1) es el mismo hueco.
  assert.equal(isSameSlot('2026-10-22T19:00:00Z', THURSDAY_21), true);
});

test('favoriteSlot elige el hueco más repetido y desempata por el más reciente', () => {
  const tuesday = '2026-10-20T19:00:00Z';
  assert.equal(favoriteSlot([THURSDAY_21, tuesday, '2026-10-22T19:00:00Z']), THURSDAY_21);
  assert.equal(favoriteSlot([tuesday, THURSDAY_21]), THURSDAY_21);
  assert.equal(favoriteSlot([]), null);
});

test('reactivationStage solo dispara dentro de la ventana de cada etapa', () => {
  assert.equal(reactivationStage(13), null);
  assert.equal(reactivationStage(14), 14);
  assert.equal(reactivationStage(16), 14);
  assert.equal(reactivationStage(17), null);
  assert.equal(reactivationStage(21), 21);
  assert.equal(reactivationStage(32), 30);
  assert.equal(reactivationStage(60), null);
  assert.equal(reactivationStage(null), null);
  assert.equal(daysSince('2026-10-01T10:00:00Z', '2026-10-15T09:00:00Z'), 13);
});

test('isSendingHour respeta el horario de 10:00 a 22:00 en Madrid', () => {
  assert.equal(isSendingHour(new Date('2026-10-29T08:59:00Z')), false); // 09:59
  assert.equal(isSendingHour(new Date('2026-10-29T09:00:00Z')), true); // 10:00
  assert.equal(isSendingHour(new Date('2026-10-29T20:59:00Z')), true); // 21:59
  assert.equal(isSendingHour(new Date('2026-10-29T21:00:00Z')), false); // 22:00
});

test('formatMatchWhen dice hoy, mañana o el día de la semana', () => {
  const now = new Date('2026-10-29T10:00:00Z');
  assert.equal(formatMatchWhen(THURSDAY_21, now), 'hoy a las 21:00');
  assert.equal(formatMatchWhen('2026-10-30T19:30:00Z', now), 'mañana a las 20:30');
  assert.equal(formatMatchWhen('2026-11-05T20:00:00Z', now), 'el jueves a las 21:00');
});

test('los textos incluyen plazas, campo y saldo cuando los hay', () => {
  const now = new Date('2026-10-29T10:00:00Z');
  const match = { starts_at: '2026-11-05T20:00:00Z', field_name: 'Ribera de Castilla', spots_left: 5 };
  assert.equal(buildRepeatSuffix(match, now), '¿Repites el jueves? Quedan 5 plazas.');
  assert.equal(buildRepeatSuffix({ ...match, starts_at: '2026-10-30T20:00:00Z', spots_left: 1 }, now), '¿Repites mañana? Queda 1 plaza.');
  assert.equal(
    buildSlotAlertMessage(match, now).body,
    'Hay partido el jueves a las 21:00 en Ribera de Castilla, tu hueco de siempre. Quedan 5 plazas.'
  );
  assert.equal(
    buildReactivationMessage(21, match, { balance: 2, now }).body,
    'Tu equipo te echa de menos. Hay partido el jueves a las 21:00 en Ribera de Castilla. Quedan 5 plazas. Tienes 2 EasyPass esperando.'
  );
  assert.equal(buildReactivationMessage(30, { ...match, field_name: null, spots_left: 0 }, { now }).body,
    'Hace un mes que no te vemos por aquí. Hay partido el jueves a las 21:00.');
  assert.deepEqual(buildFriendJoinedMessage('Pablo García', match, now), {
    title: 'Pablo se ha apuntado',
    body: 'Juega el jueves a las 21:00 en Ribera de Castilla. Quedan 5 plazas. ¿Te vienes?',
  });
  assert.equal(buildIdleBalanceMessage(1, null).title, 'Tienes 1 EasyPass sin usar');
  assert.match(buildIdleBalanceMessage(3, match, now).body, /El próximo partido es el jueves a las 21:00 en Ribera de Castilla\.$/);
});

test('groupMatchReviews agrupa por partido, respeta el orden e ignora preguntas sin responder', () => {
  const base = { match_title: 'Jueves', starts_at: '2026-11-01', city: 'Oviedo', field_name: null, avatar_url: null, comment: null, created_at: '2026-11-02' };
  const groups = groupMatchReviews([
    { ...base, match_id: 2, user_id: 1, user_name: 'Ana', teams_balance: 'unbalanced', organizer_rating: 5, field_rating: null, comment: 'Muy bien' },
    { ...base, match_id: 2, user_id: 2, user_name: 'Luis', teams_balance: null, organizer_rating: 2, field_rating: 4 },
    { ...base, match_id: 1, user_id: 1, user_name: 'Ana', teams_balance: 'balanced', organizer_rating: null, field_rating: null, field_name: 'La Herminia' },
  ]);
  assert.deepEqual(groups.map((group) => group.match_id), [2, 1]);
  assert.deepEqual(groups[0].reviews.map((review) => review.user_name), ['Ana', 'Luis']);
  assert.equal(groups[0].organizer_avg, 3.5);
  assert.equal(groups[0].field_avg, 4);
  assert.equal(groups[0].unbalanced, 1);
  assert.equal(groups[0].field_name, 'Oviedo');
  assert.equal(groups[1].organizer_avg, null);
  assert.equal(groups[1].field_name, 'La Herminia');
  assert.deepEqual(groupMatchReviews([]), []);
});

test('organizerRatingCounts pide motivo en 1-2★ y comentario si es "Otro"', () => {
  assert.equal(organizerRatingCounts(null, null, null), true);
  assert.equal(organizerRatingCounts(3, null, null), true);
  assert.equal(organizerRatingCounts(1, null, null), false);
  assert.equal(organizerRatingCounts(2, 'inventado', null), false);
  assert.equal(organizerRatingCounts(1, 'late', null), true);
  assert.equal(organizerRatingCounts(1, 'other', '  '), false);
  assert.equal(organizerRatingCounts(1, 'other', 'No apareció'), true);
});

test('isSystematicReviewer: 5+ notas al organizador y 80 % o más de 1★', () => {
  assert.equal(isSystematicReviewer([1, 1, 1, 1]), false);
  assert.equal(isSystematicReviewer([1, 1, 1, 1, null, 1]), true);
  assert.equal(isSystematicReviewer([1, 1, 1, 1, 5]), true);
  assert.equal(isSystematicReviewer([1, 1, 1, 4, 5]), false);
});

test('groupMatchReviews no cuenta en la media las notas sin motivo ni las de valoradores sistemáticos', () => {
  const base = { match_id: 7, match_title: 'Martes', starts_at: '2026-12-01', city: 'Valladolid', field_name: null, avatar_url: null, comment: null, created_at: '2026-12-02', teams_balance: null, field_rating: null };
  const [group] = groupMatchReviews([
    { ...base, user_id: 1, user_name: 'Ana', organizer_rating: 5, organizer_counts: 1, systematic: false },
    { ...base, user_id: 32, user_name: 'Luis', organizer_rating: 1, organizer_reason: 'late', organizer_counts: 1, systematic: true },
    { ...base, user_id: 3, user_name: 'Eva', organizer_rating: 2, organizer_counts: 0, systematic: false },
    { ...base, user_id: 4, user_name: 'Pablo', organizer_rating: 2, organizer_reason: 'teams', organizer_counts: 1, systematic: false },
  ]);
  assert.deepEqual(group.reviews.map((review) => review.organizer_excluded), [null, 'systematic', 'no_reason', null]);
  assert.equal(group.reviews[1].organizer_reason, 'late');
  assert.equal(group.organizer_avg, 3.5);
});
