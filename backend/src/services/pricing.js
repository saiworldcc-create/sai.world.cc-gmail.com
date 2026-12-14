// The server's own price for a booking (incl. 18% GST, in rupees). Never trust a price sent by a phone or browser.
const { quoteInternational } = require('../controllers/rates.controller');
const { quoteDomestic } = require('../controllers/domesticRates.controller');

// Booking country code -> name in the price list
const COUNTRY_NAME = { UK: 'United Kingdom', 'U.K.': 'United Kingdom', US: 'USA', 'United States': 'USA', UAE: 'UAE' };

/**
 * @param booking  the Booking (destCountry, senderPin, receiverPin)
 * @param parcel   { actualWeight, length, width, height, serviceBrand }
 * @returns { amount, gst, base, chargeableWeight } or null when the price can't be worked out
 */
async function priceForBooking(booking, parcel) {
  if (!booking || !parcel || !(Number(parcel.actualWeight) > 0) || !parcel.serviceBrand) return null;
  const dims = { actualWeight: parcel.actualWeight, length: parcel.length, width: parcel.width, height: parcel.height };
  const isIndia = String(booking.destCountry || '').trim().toLowerCase() === 'india';
  try {
    const q = isIndia
      ? await quoteDomestic({ ...dims, fromPin: booking.senderPin, toPin: booking.receiverPin })
      : await quoteInternational({ ...dims, country: COUNTRY_NAME[booking.destCountry] || booking.destCountry });
    const opt = q.options.find(o => o.brand === parcel.serviceBrand);
    if (!opt) return null;
    return { amount: opt.totalWithGst, gst: opt.gst, base: opt.totalCost, chargeableWeight: q.chargeableWeight };
  } catch (e) {
    return null;
  }
}

module.exports = { priceForBooking };
