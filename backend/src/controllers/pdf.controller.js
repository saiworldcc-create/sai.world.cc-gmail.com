const PDFDocument = require('pdfkit');
const bwipjs = require('bwip-js');
const Shipment = require('../models/Shipment');
const Booking = require('../models/Booking');
const { cleanAwb, formatAwb } = require('../utils/awb');
const { plain } = require('../services/pdfService');
const C = require('../config/company');

// Big routing code on the label: the destination country (never letters from the street address)
const COUNTRY_CODE = { usa: 'USA', 'united states': 'USA', uk: 'UK', 'united kingdom': 'UK', canada: 'CAN', australia: 'AUS', germany: 'GER', france: 'FRA', uae: 'UAE', singapore: 'SGP', 'new zealand': 'NZL', 'saudi arabia': 'KSA', china: 'CHN', india: 'IND' };
const routeCode = (country) => {
  const c = plain(country);
  return COUNTRY_CODE[c.toLowerCase()] || c.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'SAI';
};

// 4 x 6 inch parcel label
exports.generateAWB = async (req, res) => {
  try {
    const awb = cleanAwb(req.params.awb);
    // The parcel record has the measured weight; the booking has the phones and full addresses
    const [s, b] = await Promise.all([Shipment.findOne({ awb }).lean(), Booking.findOne({ awb }).lean()]);
    if (!s && !b) return res.status(404).json({ success: false, message: 'AWB not found' });
    const S = s || {}, B = b || {}, P = B.pickupDetails || {};
    const country = B.destCountry || String(S.destination || '').split(',').pop();
    const weight = P.chargeableWeight ? `${P.chargeableWeight} kg` : (/\d/.test(S.chargeableWeight || '') ? S.chargeableWeight : B.estimatedWeight) || 'To be weighed';
    const from = { name: B.senderName || S.sender, phone: B.senderPhone, address: B.senderAddress || S.origin };
    const to = { name: B.receiverName || S.receiver, phone: B.receiverPhone, address: B.receiverAddress || S.destination };

    // Barcode and QR both hold the AWB, so the driver app can scan either one
    const [bar, qr] = await Promise.all([
      bwipjs.toBuffer({ bcid: 'code128', text: awb, scale: 3, height: 15 }),
      bwipjs.toBuffer({ bcid: 'qrcode', text: `${C.SITE}/tracking?awb=${encodeURIComponent(awb)}`, scale: 3 }),
    ]);

    const doc = new PDFDocument({ size: [288, 432], margin: 0, info: { Title: `AWB ${awb}` } });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="AWB_${awb.replace(/[^A-Z0-9-]/g, '')}.pdf"`);
    doc.pipe(res);
    const L = 12, W = 264;
    const line = (y) => doc.moveTo(L, y).lineTo(L + W, y).lineWidth(1).stroke('#000000');
    // Shrinks nothing and never overflows: long text is cut with "..."
    const box = (t, x, y, o) => doc.text(plain(t) || '-', x, y, { ellipsis: true, lineBreak: true, ...o });

    doc.fillColor('#000000').rect(L, 12, W, 408).stroke();
    doc.font('Helvetica-Bold').fontSize(15).text('SAI INTERNATIONAL', L, 21, { width: W, align: 'center' });
    doc.font('Helvetica').fontSize(8).text(`Couriers & Cargo   |   ${C.PHONES[0]}`, L, 38, { width: W, align: 'center' });
    line(52);
    doc.image(bar, L + 22, 60, { width: W - 44, height: 44 });
    doc.font('Helvetica-Bold').fontSize(15).text(formatAwb(awb), L, 110, { width: W, align: 'center' });
    line(132);
    doc.fontSize(34).text(routeCode(country), L + 8, 142, { width: 120, height: 40 });
    doc.font('Helvetica').fontSize(8).text('Weight', 150, 142);
    doc.font('Helvetica-Bold').fontSize(13); box(weight, 150, 153, { width: 120, height: 16 });
    line(182);
    doc.font('Helvetica-Bold').fontSize(8).text('DELIVER TO', L + 8, 190);
    doc.fontSize(12); box(to.name, L + 8, 202, { width: W - 16, height: 15 });
    doc.font('Helvetica').fontSize(10); box(to.address, L + 8, 218, { width: W - 16, height: 38 });
    doc.font('Helvetica-Bold').fontSize(10); box([plain(country), plain(to.phone)].filter(Boolean).join('   |   '), L + 8, 259, { width: W - 16, height: 13 });
    line(278);
    doc.fontSize(8).text('FROM', L + 8, 286);
    doc.font('Helvetica').fontSize(9); box([from.name, from.phone].filter(Boolean).join('   |   '), L + 8, 297, { width: 160, height: 22 });
    box(from.address, L + 8, 320, { width: 160, height: 33 });
    doc.font('Helvetica-Bold').fontSize(8).text('CONTENTS', L + 8, 360);
    doc.font('Helvetica').fontSize(9); box(S.contents || B.itemCategory || 'Parcel', L + 8, 371, { width: 160, height: 34 });
    doc.image(qr, 192, 290, { width: 74 });
    doc.fontSize(7).text('Scan to track', 184, 368, { width: 90, align: 'center' });
    doc.end();
  } catch (err) {
    console.error('Label PDF error:', err);
    if (!res.headersSent) res.status(500).json({ success: false, message: 'Could not make the label. Please try again.' });
    else res.end();
  }
};
