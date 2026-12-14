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

module.exports = { newAwb, randomDigits };
