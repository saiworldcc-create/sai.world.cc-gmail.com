/**
 * Domestic (within India) pricing.
 *
 * The super admin sets every price directly in the admin panel — no carrier
 * sheet and no automatic margin. Stored in AppSetting under `domesticRates`.
 *
 * Price for a parcel = first 500 g price + (each extra 500 g × extra price),
 * on the chargeable weight = max(actual, L×W×H / 5000), rounded up to 0.5 kg.
 * Prices are entered EXCLUDING GST; the customer app adds GST on top.
 */
const AppSetting = require('../models/AppSetting');

const SETTING_KEY = 'domesticRates';

// Fixed zones. The zone is picked from the pickup and delivery PIN codes.
const ZONES = [
  { id: 'local', name: 'Within city' },
  { id: 'state', name: 'Within state' },
  { id: 'metro', name: 'Metro cities' },
  { id: 'national', name: 'Rest of India' },
  { id: 'special', name: 'North-East, J&K & islands' },
];

// Fixed customer-facing services (Sai names only).
const SERVICES = [
  { id: 'dom-express', name: 'Sai Domestic Express' },
  { id: 'dom-standard', name: 'Sai Domestic Standard' },
];

// First 3 PIN digits of metro delivery areas.
const METRO_PREFIXES = ['110', '400', '700', '600', '560', '500', '411', '380'];
// North-East (78x, 79x), Jammu & Kashmir / Ladakh (18x, 19x), Andaman & Nicobar (744).
const SPECIAL_PREFIXES_2 = ['78', '79', '18', '19'];
const SPECIAL_PREFIXES_3 = ['744'];

const PIN_RE = /^[1-9][0-9]{5}$/;

function emptyConfig() {
  const rates = {};
  SERVICES.forEach((s) => {
    rates[s.id] = { enabled: false, zones: {} };
    ZONES.forEach((z) => { rates[s.id].zones[z.id] = { first: 0, extra: 0, days: '' }; });
  });
  return { rates, updatedAt: null, updatedBy: null };
}

/** Merge a stored config onto the fixed shape so new zones/services never break old data. */
function normalise(stored) {
  const base = emptyConfig();
  if (!stored || !stored.rates) return base;
  SERVICES.forEach((s) => {
    const src = stored.rates[s.id] || {};
    base.rates[s.id].enabled = Boolean(src.enabled);
    ZONES.forEach((z) => {
      const zr = (src.zones || {})[z.id] || {};
      base.rates[s.id].zones[z.id] = {
        first: Number(zr.first) || 0,
        extra: Number(zr.extra) || 0,
        days: typeof zr.days === 'string' ? zr.days : '',
      };
    });
  });
  base.updatedAt = stored.updatedAt || null;
  base.updatedBy = stored.updatedBy || null;
  return base;
}

async function loadConfig() {
  const doc = await AppSetting.findOne({ key: SETTING_KEY });
  return normalise(doc && doc.value);
}

function zoneForPins(fromPin, toPin) {
  if (fromPin.slice(0, 3) === toPin.slice(0, 3)) return 'local';
  if (fromPin.slice(0, 2) === toPin.slice(0, 2)) return 'state';
  if (SPECIAL_PREFIXES_2.includes(toPin.slice(0, 2)) || SPECIAL_PREFIXES_3.includes(toPin.slice(0, 3))) return 'special';
  if (METRO_PREFIXES.includes(toPin.slice(0, 3))) return 'metro';
  return 'national';
}

function priceFor(rate, chargeableWeight) {
  const extraSteps = Math.max(0, Math.ceil((chargeableWeight - 0.5) / 0.5));
  return Math.round(rate.first + extraSteps * rate.extra);
}

const GST_RATE = 0.18;

/**
 * Server-side domestic quote (also used when a pickup is recorded, so the browser can't set the price).
 * Throws { status, message } for bad input. Prices from the admin panel are excluding GST.
 */
async function quoteDomestic(body = {}) {
  const fromPin = String(body.fromPin || '').trim();
  const toPin = String(body.toPin || '').trim();
  const num = (v, max) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
  const aw = parseFloat(body.actualWeight) || 0;
  const l = num(body.length, 300); const w = num(body.width, 300); const h = num(body.height, 300);

  if (!PIN_RE.test(fromPin) || !PIN_RE.test(toPin)) throw Object.assign(new Error('Enter valid 6-digit PIN codes.'), { status: 400 });
  if (aw <= 0 || aw > 500) throw Object.assign(new Error('Weight must be between 0 and 500 kg.'), { status: 400 });

  const volWeight = (l * w * h) / 5000;
  const chargeableWeight = Math.ceil(Math.max(aw, volWeight) * 2) / 2;
  const zoneId = zoneForPins(fromPin, toPin);
  const zone = ZONES.find((z) => z.id === zoneId);
  const config = await loadConfig();

  const options = SERVICES
    .filter((s) => config.rates[s.id].enabled)
    .map((s) => ({ service: s, rate: config.rates[s.id].zones[zoneId] }))
    .filter(({ rate }) => rate.first > 0)
    .map(({ service, rate }) => {
      const totalCost = priceFor(rate, chargeableWeight);
      const gst = Math.round(totalCost * GST_RATE);
      return {
        brand: service.id,
        name: service.name,
        transit: rate.days ? `${rate.days} working days` : '',
        totalCost, gst, totalWithGst: totalCost + gst,
      };
    })
    .sort((a, b) => a.totalCost - b.totalCost);
  return { zone, chargeableWeight, volWeight, actualWeight: aw, gstRate: GST_RATE, options };
}
exports.quoteDomestic = quoteDomestic;

// ---------- Public: customer quote ----------
exports.calculateDomestic = async (req, res) => {
  try {
    const q = await quoteDomestic(req.body);
    if (!q.options.length) {
      return res.status(404).json({ success: false, zone: q.zone, message: 'Domestic prices are not set for this route yet. Please call us.' });
    }
    return res.json({ success: true, ...q });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ success: false, message: err.message });
    console.error('Domestic rate error:', err);
    return res.status(500).json({ success: false, message: 'Server error calculating domestic price.' });
  }
};

// ---------- Super admin: read & update ----------
exports.getDomesticConfig = async (req, res) => {
  try {
    const config = await loadConfig();
    return res.json({ success: true, zones: ZONES, services: SERVICES, metroPrefixes: METRO_PREFIXES, ...config });
  } catch (err) {
    console.error('Get domestic rates error:', err);
    return res.status(500).json({ success: false, message: 'Could not load domestic prices.' });
  }
};

exports.updateDomesticConfig = async (req, res) => {
  try {
    const incoming = req.body && req.body.rates;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ success: false, message: 'No prices sent.' });
    }

    const errors = [];
    const clean = emptyConfig();
    SERVICES.forEach((s) => {
      const src = incoming[s.id] || {};
      clean.rates[s.id].enabled = Boolean(src.enabled);
      ZONES.forEach((z) => {
        const zr = (src.zones || {})[z.id] || {};
        // Blank or missing means "not offered" (0); anything else must be a valid number.
        const num = (v) => (v === undefined || v === null || v === '' ? 0 : Number(v));
        const first = num(zr.first);
        const extra = num(zr.extra);
        const days = String(zr.days || '').trim().slice(0, 12);
        if (!Number.isFinite(first) || first < 0 || first > 100000) errors.push(`${s.name} · ${z.name}: first 500 g price is invalid`);
        if (!Number.isFinite(extra) || extra < 0 || extra > 100000) errors.push(`${s.name} · ${z.name}: extra 500 g price is invalid`);
        if (days && !/^[0-9]{1,2}(\s*-\s*[0-9]{1,2})?$/.test(days)) errors.push(`${s.name} · ${z.name}: days must look like "2" or "2-3"`);
        clean.rates[s.id].zones[z.id] = { first: Math.round(first) || 0, extra: Math.round(extra) || 0, days: days.replace(/\s+/g, '') };
      });
      if (clean.rates[s.id].enabled && !ZONES.some((z) => clean.rates[s.id].zones[z.id].first > 0)) {
        errors.push(`${s.name} is switched on but has no prices`);
      }
    });
    if (errors.length) return res.status(400).json({ success: false, message: errors[0], errors });

    clean.updatedAt = new Date().toISOString();
    clean.updatedBy = req.admin ? (req.admin.email || req.admin.name || String(req.admin._id)) : null;

    await AppSetting.findOneAndUpdate(
      { key: SETTING_KEY },
      { key: SETTING_KEY, value: clean },
      { upsert: true, new: true }
    );
    return res.json({ success: true, message: 'Domestic prices saved.', zones: ZONES, services: SERVICES, metroPrefixes: METRO_PREFIXES, ...clean });
  } catch (err) {
    console.error('Update domestic rates error:', err);
    return res.status(500).json({ success: false, message: 'Could not save domestic prices.' });
  }
};

// Exported for tests
exports._internals = { zoneForPins, priceFor, normalise, ZONES, SERVICES };
