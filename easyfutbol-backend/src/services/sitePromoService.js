// Promo general por fechas (p. ej. Black Friday): un % de descuento en todo lo
// que se cobra en la app (packs EasyPass, pago directo de partidos y la primera
// cuota de Plus). Las fechas son días completos en hora de Madrid, ambos incluidos.
//
// Configurable sin tocar código:
//   SITE_PROMO_ENABLED=false       apaga la promo
//   SITE_PROMO_START_DATE=YYYY-MM-DD
//   SITE_PROMO_END_DATE=YYYY-MM-DD
//   SITE_PROMO_PERCENT=15
//   SITE_PROMO_LABEL="Black Friday"
const DEFAULT_START_DATE = '2026-11-27';
const DEFAULT_END_DATE = '2026-11-29';
const DEFAULT_PERCENT = 15;
const DEFAULT_LABEL = 'Black Friday';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function madridDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

export function getSitePromo(date = new Date(), env = process.env) {
  const enabled = !['0', 'false', 'off'].includes(String(env.SITE_PROMO_ENABLED ?? 'true').trim().toLowerCase());
  const startDate = String(env.SITE_PROMO_START_DATE || DEFAULT_START_DATE).trim();
  const endDate = String(env.SITE_PROMO_END_DATE || DEFAULT_END_DATE).trim();
  const percent = Number(env.SITE_PROMO_PERCENT || DEFAULT_PERCENT);
  const label = String(env.SITE_PROMO_LABEL || DEFAULT_LABEL).trim().slice(0, 40);
  const today = madridDate(date);
  const isValidPercent = Number.isFinite(percent) && percent > 0 && percent < 100;
  const inWindow = DATE_RE.test(startDate) && DATE_RE.test(endDate) && today >= startDate && today <= endDate;
  const active = enabled && isValidPercent && inWindow;

  return {
    active,
    percent: active ? percent : 0,
    label,
    startDate,
    endDate,
  };
}

export function applySitePromo(cents, promo) {
  const value = Number(cents || 0);
  if (!promo?.active || !value) return value;
  return Math.round(value * (1 - promo.percent / 100));
}

// Lo que ve la app para pintar el banner.
export function serializeSitePromo(promo) {
  return promo?.active
    ? { active: true, percent: promo.percent, label: promo.label, start_date: promo.startDate, end_date: promo.endDate }
    : { active: false };
}

// Cupón de Stripe para la primera cuota de Plus. Se crea la primera vez que hace
// falta con un id fijo, así que llamarlo varias veces no duplica nada.
export async function getSitePromoStripeCouponId(stripe, promo) {
  if (!stripe || !promo?.active) return null;
  const id = `ef_site_promo_${promo.startDate.replace(/-/g, '')}_${promo.percent}`;
  try {
    await stripe.coupons.retrieve(id);
    return id;
  } catch (error) {
    if (error?.code !== 'resource_missing') {
      console.error('[SITE PROMO coupon]', error?.message || error);
      return null;
    }
  }
  try {
    await stripe.coupons.create({
      id,
      percent_off: promo.percent,
      duration: 'once',
      name: `${promo.label} -${promo.percent}%`,
      metadata: { kind: 'site_promo', startDate: promo.startDate, endDate: promo.endDate },
    });
  } catch (error) {
    // Dos checkouts a la vez pueden intentar crearlo: si ya existe, vale.
    // Cualquier otro fallo no debe impedir contratar Plus: sigue sin descuento.
    if (error?.code !== 'resource_already_exists') {
      console.error('[SITE PROMO coupon]', error?.message || error);
      return null;
    }
  }
  return id;
}
