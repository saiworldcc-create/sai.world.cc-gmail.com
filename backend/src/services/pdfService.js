const PDFDocument = require('pdfkit');
const { formatAwb } = require('../utils/awb');
const { istTime } = require('../utils/time');
const C = require('../config/company');

// The built-in PDF fonts can't draw every character (emoji, Telugu, tick marks): swap common ones, drop the rest
const plain = (v) => String(v ?? '').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/₹/g, 'Rs ').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '').trim();

/** Booking confirmation (attached to the customer's email). It is not a tax invoice: the price is set after weighing. */
function generateBookingInvoicePDF(b) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Pickup booking ${b.awb}`, Author: C.NAME } });
      const out = [];
      doc.on('data', (x) => out.push(x)); doc.on('end', () => resolve(Buffer.concat(out))); doc.on('error', reject);
      const L = 50, W = doc.page.width - 100;

      doc.rect(0, 0, doc.page.width, 84).fill('#1D4ED8');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(19).text(C.NAME, L, 24, { width: W });
      doc.font('Helvetica').fontSize(10).text(`GSTIN ${C.GSTIN}   |   ${C.SITE.replace(/^https?:\/\//, '')}`, L, 50, { width: W });

      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(16).text('Pickup booking confirmation', L, 106);
      doc.font('Helvetica').fontSize(10).fillColor('#64748B').text(`Booked on ${istTime(b.createdAt || new Date())}`, L, 127);

      doc.roundedRect(L, 150, W, 66, 8).fill('#EAF1FF');
      doc.fillColor('#1E3A8A').font('Helvetica').fontSize(10).text('Tracking number (AWB)', L, 161, { width: W, align: 'center' });
      doc.fillColor('#1D4ED8').font('Helvetica-Bold').fontSize(24).text(formatAwb(b.awb), L, 178, { width: W, align: 'center' });

      let y = 238;
      const section = (title, list) => {
        doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text(title, L, y);
        y += 17;
        doc.moveTo(L, y).lineTo(L + W, y).lineWidth(0.7).stroke('#CBD5E1');
        y += 8;
        list.map(([k, v]) => [k, plain(v)]).filter(([, v]) => v).forEach(([k, v]) => {
          const text = v.slice(0, 400);
          doc.font('Helvetica').fontSize(10.5);
          const h = doc.heightOfString(text, { width: W - 140 }); // long addresses push the next line down
          doc.fillColor('#64748B').text(k, L, y, { width: 130 });
          doc.fillColor('#0F172A').text(text, L + 140, y, { width: W - 140 });
          y += h + 6;
        });
        y += 10;
      };
      section('Pickup', [['Name', b.senderName], ['Phone', b.senderPhone], ['Address', b.senderAddress], ['When', [b.pickupDate || 'Earliest available', b.pickupTimeSlot].filter(Boolean).join(', ')], ['Branch', b.branchZone]]);
      section('Delivery', [['Name', b.receiverName], ['Phone', b.receiverPhone], ['Address', b.receiverAddress], ['Country', b.destCountry]]);
      section('Parcel', [['Contents', b.itemCategory], ['Weight (estimate)', b.estimatedWeight], ['Notes', b.specialInstructions]]);

      doc.font('Helvetica').fontSize(10).fillColor('#334155')
        .text('Our pickup partner weighs the parcel at your door. The final price is set then, and you get a GST invoice when you pay. This page is a booking confirmation, not a tax invoice.', L, y, { width: W });
      doc.moveDown(0.6).fillColor('#1D4ED8').text(`Track: ${C.SITE}/tracking?awb=${b.awb}`, { link: `${C.SITE}/tracking?awb=${b.awb}` });

      doc.fontSize(9).fillColor('#64748B').text(`Call or WhatsApp ${C.PHONES[0]}   |   ${C.EMAIL}\n${C.ADDRESS}`, L, doc.page.height - 92, { width: W, align: 'center' });
      doc.end();
    } catch (err) { reject(err); }
  });
}

module.exports = { generateBookingInvoicePDF, plain };
