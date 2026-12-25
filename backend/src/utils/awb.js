// One place that makes Sai AWB numbers: 12 random digits (strong randomness), checked against
// existing bookings and shipments so a number is never handed out twice.
const crypto = require('crypto');

function randomDigits(n = 12) {
  let out = String(crypto.randomInt(1, 10)); // never starts with 0
  while (out.length < n) out += String(crypto.randomInt(0, 10));
  return out;
}

async function newAwb() {
  const Booking = require('../models/Booking');
  const Shipment = require('../models/Shipment');
  for (let i = 0; i < 8; i++) {
    const awb = randomDigits(12);
    const [b, s] = await Promise.all([Booking.countDocuments({ awb }), Shipment.countDocuments({ awb })]);
    if (!b && !s) return awb;
  }
  throw new Error('Could not create a new AWB number. Please try again.');
}

/** What people type or paste -> the stored form. "4257 5052 4197" and "4257-5052-4197" both work; older SAI-... numbers stay as they are. */
function cleanAwb(value) {
  const raw = String(value || '').trim().toUpperCase().slice(0, 60);
  const compact = raw.replace(/[\s\-.]/g, '');
  return /^\d{12}$/.test(compact) ? compact : raw.replace(/\s+/g, '');
}

/** Easier to read out on the phone: 4257 5052 4197 */
const formatAwb = (awb) => (/^\d{12}$/.test(String(awb)) ? String(awb).replace(/(\d{4})(?=\d)/g, '$1 ') : String(awb || ''));

module.exports = { newAwb, randomDigits, cleanAwb, formatAwb };
