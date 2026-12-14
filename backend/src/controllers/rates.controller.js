const AppSetting = require('../models/AppSetting');

const { getRates } = require('../services/rateStore');
let carrierData = null;
// Latest price list (database first; edits apply at once, no restart)
async function loadRates() {
  carrierData = await getRates();
  return carrierData;
}

const GST_RATE = 0.18;

// Customer-facing services (white-label: the partner carrier is never sent to the browser)
const SERVICES = {
  'Sai Exp':      { name: 'Sai Express',  tagline: 'Fastest Delivery',   transit: '4-5 Business Days', carrier: 'dhl' },
  'Sai Priority': { name: 'Sai Priority', tagline: 'Premium & Reliable', transit: '5-7 Business Days', carrier: 'ups' },
};

function roundChargeable(weight) {
  return Math.ceil(weight * 2) / 2;
}

/**
 * Buying price for one zone's price table at a chargeable weight.
 * - Uses the smallest listed weight that is >= the parcel (so 20.5 kg uses the 21 kg row).
 * - Above the last row (30 kg): that row + the zone's own per-kg rate (from its 25-30 kg rows).
 */
function tablePrice(table, weight) {
  if (!table) return 0;
  const rows = Object.keys(table).map(Number).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!rows.length) return 0;
  const w = roundChargeable(weight);
  const row = rows.find(r => r >= w - 1e-9);
  if (row !== undefined) return Number(table[String(row)] ?? table[row.toFixed(1)]) || 0;
  const top = rows[rows.length - 1];
  const topPrice = Number(table[String(top)]) || 0;
  const lower = rows.filter(r => r <= top - 5).pop();
  const perKg = lower !== undefined && Number(table[String(lower)]) > 0
    ? (topPrice - Number(table[String(lower)])) / (top - lower)
    : topPrice / top;
  return Math.round(topPrice + (w - top) * Math.max(perKg, 0));
}

async function marginPercent() {
  let pct = 15;
  const setting = await AppSetting.findOne({ key: 'profitMargin' });
  if (setting && setting.value !== undefined) {
    const parsed = parseFloat(setting.value);
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 300) pct = parsed;
  }
  return pct;
}

/**
 * Server-side international quote. Used by the price calculator AND when a booking is saved,
 * so the price can never be set by the browser.
 * Returns { chargeableWeight, volWeight, options: [{ brand, name, tagline, transit, totalCost, gst, totalWithGst }] }
 */
async function quoteInternational({ country, actualWeight, length, width, height }) {
  const data = await loadRates();
  if (!data) throw Object.assign(new Error('Pricing data unavailable.'), { status: 500 });
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const aw = num(actualWeight);
  if (!country || !aw) throw Object.assign(new Error('Country and actual weight are required.'), { status: 400 });
  if (aw > 500) throw Object.assign(new Error('For parcels over 500 kg please call us for a cargo quote.'), { status: 400 });
  const l = Math.min(num(length), 300), w = Math.min(num(width), 300), h = Math.min(num(height), 300);
  const volWeight = (l * w * h) / 5000;
  const chargeableWeight = roundChargeable(Math.max(aw, volWeight));
  const multiplier = 1 + (await marginPercent()) / 100;

  const countryMap = (data.countryMap || []).find(c => c.name === country) || {};
  const options = [];
  for (const [brand, svc] of Object.entries(SERVICES)) {
    const rates = data.carriers?.[svc.carrier]?.rates || {};
    const zone = countryMap[svc.carrier] || country;
    const table = rates[zone] || rates[zone + 'Zone'] || rates[country];
    const cost = tablePrice(table, chargeableWeight);
    if (cost > 0) {
      const totalCost = Math.round(cost * multiplier);
      const gst = Math.round(totalCost * GST_RATE);
      options.push({ brand, name: svc.name, tagline: svc.tagline, transit: svc.transit, totalCost, gst, totalWithGst: totalCost + gst });
    }
  }
  options.sort((a, b) => a.totalCost - b.totalCost);
  return { chargeableWeight, volWeight: Math.round(volWeight * 100) / 100, actualWeight: aw, gstRate: GST_RATE, options };
}

exports.quoteInternational = quoteInternational;
exports.GST_RATE = GST_RATE;

exports.legacyGet = (req, res) => {
  res.json({ success: true, message: 'Please use POST /api/v1/rates/calculate' });
};

exports.getCountries = async (req, res) => {
  try {
    await loadRates();
    if (!carrierData) return res.status(500).json({ success: false, message: 'Country data unavailable.' });

    // Only countries that have an online price (zone names like "Zone 1" are not countries)
    const set = new Set((carrierData.countryMap || []).map(c => c.name));
    const countries = Array.from(set).sort();
    return res.json({ success: true, countries });
  } catch (err) {
    console.error('Failed to get countries:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.calculateRates = async (req, res) => {
  try {
    const q = await quoteInternational(req.body || {});
    if (!q.options.length) {
      return res.status(404).json({ success: false, message: `No service for ${req.body.country} yet. Please call us for a quote.` });
    }
    // Only what the customer may see: Sai service names and prices. No partner carrier, buying price or margin.
    return res.json({ success: true, ...q });
  } catch (err) {
    if (err.status && err.status < 500) return res.status(err.status).json({ success: false, message: err.message });
    console.error('Calculate rate error:', err);
    res.status(500).json({ success: false, message: 'Server error calculating rates.' });
  }
};
