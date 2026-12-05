import test from 'node:test';
import assert from 'node:assert/strict';
import { getValladolidPackCampaign, getPackPricing } from '../src/services/easypassCampaignService.js';

const env = {
  EASYPASS_PROMOTION_START_DATE: '2026-09-04',
  EASYPASS_PROMOTION_PERCENT: '10',
};

test('activa el código promocional para Valladolid desde el 4 de septiembre en hora de Madrid', () => {
  const campaign = getValladolidPackCampaign(
    { locationSlug: 'valladolid' },
    new Date('2026-09-03T22:00:00.000Z'),
    env
  );

  assert.equal(campaign.active, true);
  assert.equal(campaign.percent, 10);
});

test('no activa el descuento antes de la fecha de inicio', () => {
  const campaign = getValladolidPackCampaign(
    { locationSlug: 'valladolid' },
    new Date('2026-09-03T21:59:59.000Z'),
    env
  );

  assert.equal(campaign.active, false);
});

test('no activa el código promocional en Asturias', () => {
  const campaign = getValladolidPackCampaign(
    { locationSlug: 'asturias' },
    new Date('2026-09-04T10:00:00.000Z'),
    env
  );

  assert.equal(campaign.active, false);
});

test('la disponibilidad depende de la sede y la fecha, no del ID del cupón', () => {
  const campaign = getValladolidPackCampaign(
    { locationSlug: 'valladolid' },
    new Date('2026-09-04T10:00:00.000Z'),
    env
  );

  assert.equal(campaign.active, true);
});

test('personal discount stacks with Plus and is kept when the first-pack 50% wins', () => {
  const personalDiscount = { active: true, percent: 15 };
  const five = getPackPricing({ price_cents: 4500, easyPassAmount: 5 }, { subscriptionPercent: 10, firstPackDiscountUsed: true, personalDiscount });
  assert.equal(five.priceCents, 3443);
  assert.equal(five.personalDiscountApplied, true);
  assert.equal(five.personalDiscountPercent, 15);

  const single = getPackPricing({ price_cents: 1000, easyPassAmount: 1 }, { personalDiscount });
  assert.equal(single.firstPackDiscountApplied, true);
  assert.equal(single.personalDiscountApplied, false);
});

test('personal discount and site promo do not stack: the larger wins', () => {
  const pack = { price_cents: 4500, easyPassAmount: 5 };
  const personalDiscount = { active: true, percent: 15 };
  const bigger = getPackPricing(pack, { firstPackDiscountUsed: true, personalDiscount, sitePromo: { active: true, percent: 20 } });
  assert.equal(bigger.sitePromoApplied, true);
  assert.equal(bigger.personalDiscountApplied, false);
  assert.equal(bigger.priceCents, 3600);

  const tie = getPackPricing(pack, { firstPackDiscountUsed: true, personalDiscount, sitePromo: { active: true, percent: 15 } });
  assert.equal(tie.personalDiscountApplied, true);
  assert.equal(tie.sitePromoApplied, false);
});
