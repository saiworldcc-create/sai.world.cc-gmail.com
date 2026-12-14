// International price list (partner buying prices by zone and weight).
// Kept in the database so edits survive Render redeploys; the file in src/data is only the starting copy.
const fs = require('fs');
const path = require('path');
const AppSetting = require('../models/AppSetting');

const FILE = path.join(__dirname, '../data/carrierRates.json');
const KEY = 'carrierRates';
let cache = null;
let cacheAt = 0;
const MAX_AGE = 60 * 1000;

const readFile = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return null; } };

function isValid(data) {
  return Boolean(data && data.carriers && typeof data.carriers === 'object' && Array.isArray(data.countryMap));
}

async function getRates() {
  if (cache && Date.now() - cacheAt < MAX_AGE) return cache;
  let data = null;
  try {
    const doc = await AppSetting.findOne({ key: KEY }).lean();
    if (doc && isValid(doc.value)) data = doc.value;
  } catch (e) { /* database not reachable: use the file */ }
  cache = data || cache || readFile();
  cacheAt = Date.now();
  return cache;
}

async function saveRates(data) {
  if (!isValid(data)) throw Object.assign(new Error('The price list is not in the expected format.'), { status: 400 });
  await AppSetting.findOneAndUpdate({ key: KEY }, { $set: { value: data } }, { upsert: true, new: true });
  cache = data;
  cacheAt = Date.now();
  try { fs.writeFileSync(FILE, JSON.stringify(data, null, 2), 'utf8'); } catch (e) { /* read-only disk is fine */ }
  return data;
}

module.exports = { getRates, saveRates, isValid };
