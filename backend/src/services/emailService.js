/** Every email the business sends. Sending itself is in mailer.js. */
const { generateBookingInvoicePDF } = require('./pdfService');
const { sendMail, checkConnection, isConfigured, explain } = require('./mailer');
const { formatAwb } = require('../utils/awb');
const { istTime } = require('../utils/time');
const C = require('../config/company');

// Anything typed by a visitor is made safe before it goes into an email
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = (v) => String(v || '').replace(/\D/g, '');
const oneLine = (v, max = 120) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
const isEmail = (v) => /^[^\s@,;]+@[^\s@,;]+\.[a-zA-Z]{2,}$/.test(String(v || '').trim());
const alertTo = () => process.env.ALERT_EMAIL || C.EMAIL;
const trackLink = (awb) => `${C.SITE}/tracking?awb=${encodeURIComponent(awb)}`;

// ---------- Shared look (simple tables: works in Gmail, Outlook and phones) ----------
const button = (href, label, color = '#1D4ED8') =>
  `<a href="${esc(href)}" style="display:inline-block;background:${color};color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;margin:4px 6px 4px 0;">${esc(label)}</a>`;

const rows = (list) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;border-collapse:collapse;margin:0 0 20px;">${
  list.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '').map(([k, v]) =>
    `<tr><td style="padding:7px 12px 7px 0;color:#64748B;width:36%;vertical-align:top;">${esc(k)}</td><td style="padding:7px 0;color:#0F172A;vertical-align:top;">${esc(v)}</td></tr>`).join('')}</table>`;

const heading = (t) => `<h2 style="font-size:16px;color:#0F172A;margin:0 0 6px;padding-bottom:6px;border-bottom:1px solid #E3E8F0;">${esc(t)}</h2>`;

const awbBox = (awb, label = 'Your tracking number (AWB)') => `
  <div style="background:#EAF1FF;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px;">
    <div style="font-size:13px;color:#1E3A8A;">${esc(label)}</div>
    <div style="font-size:28px;font-weight:bold;color:#1D4ED8;letter-spacing:1px;margin-top:4px;">${esc(formatAwb(awb))}</div>
  </div>`;

const layout = (preview, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#F4F7FB;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E3E8F0;border-radius:14px;">
  <tr><td style="background:#1D4ED8;border-radius:14px 14px 0 0;padding:20px 24px;color:#ffffff;font-size:18px;font-weight:bold;">Sai International <span style="font-weight:normal;">Couriers &amp; Cargo</span></td></tr>
  <tr><td style="padding:24px;font-size:15px;line-height:1.55;">${body}</td></tr>
  <tr><td style="padding:16px 24px;border-top:1px solid #E3E8F0;font-size:12px;color:#64748B;line-height:1.6;">
    ${esc(C.NAME)} · GSTIN ${esc(C.GSTIN)}<br>${esc(C.ADDRESS)}<br>Call or WhatsApp ${esc(C.PHONES[0])} · <a href="${esc(C.SITE)}" style="color:#1D4ED8;">${esc(C.SITE.replace(/^https?:\/\//, ''))}</a>
  </td></tr>
</table></td></tr></table></body></html>`;

// Background emails never break a booking: they report true/false
async function quietly(what, send) {
  try { const r = await send(); console.log(`✉️ ${what} sent (${r.id || 'ok'})`); return true; }
  catch (err) { console.error(`✉️ ${what} NOT sent: ${explain(err)}`); return false; }
}

// ---------- Office alerts ----------
const sendBookingAlert = (b) => quietly('Booking alert', () => sendMail({
  to: alertTo(),
  subject: oneLine(`New pickup ${b.awb}: ${b.senderName} to ${b.destCountry}`),
  html: layout(`${b.senderName}, ${b.pickupDate || 'earliest'} ${b.pickupTimeSlot || ''}`, `
    ${awbBox(b.awb, 'New pickup booking')}
    ${heading('Collect from')}${rows([['Name', b.senderName], ['Phone', b.senderPhone], ['Address', b.senderAddress], ['Branch', b.branchZone], ['When', [b.pickupDate, b.pickupTimeSlot].filter(Boolean).join(', ')]])}
    ${heading('Deliver to')}${rows([['Name', b.receiverName], ['Phone', b.receiverPhone], ['Address', b.receiverAddress], ['Country', b.destCountry]])}
    ${heading('Parcel')}${rows([['Contents', b.itemCategory], ['Weight (estimate)', b.estimatedWeight], ['Notes', b.specialInstructions]])}
    ${button(`tel:+${digits(b.senderPhone)}`, 'Call customer')}${button(`https://wa.me/${digits(b.senderPhone)}`, 'WhatsApp', '#15803D')}`),
}));

async function sendContactAlert(c) {
  const ok = await quietly('Enquiry alert', () => sendMail({
    to: alertTo(),
    replyTo: isEmail(c.email) ? c.email.trim() : undefined,
    subject: oneLine(`New enquiry from ${c.name} (${c.phone})`),
    html: layout(c.message || `Enquiry about ${c.destCountry || 'our services'}`, `
      ${heading('New enquiry from the website')}
      ${rows([['Name', c.name], ['Phone', c.phone], ['Email', c.email], ['Branch', c.branch], ['Country', c.destCountry], ['Parcel', c.shipmentCategory], ['Weight', c.parcelWeight], ['Pickup address', c.pickupAddress], ['Message', c.message]])}
      ${button(`tel:+${digits(c.phone)}`, 'Call customer')}${button(`https://wa.me/${digits(c.phone)}`, 'WhatsApp', '#15803D')}`),
  }));
  if (isEmail(c.email)) {
    await quietly('Enquiry receipt', () => sendMail({
      to: c.email.trim(),
      subject: 'We received your enquiry - Sai International',
      html: layout('We will call you back soon.', `
        <p>Dear ${esc(c.name)},</p>
        <p>Thank you for contacting Sai International. We received your enquiry${c.destCountry ? ` about sending a parcel to <strong>${esc(c.destCountry)}</strong>` : ''} and will call you on <strong>${esc(c.phone)}</strong>.</p>
        <p>In a hurry? Call or WhatsApp us now:</p>
        ${button(`tel:${C.PHONE_LINK}`, `Call ${C.PHONES[0]}`)}${button(`https://wa.me/${C.WHATSAPP}`, 'WhatsApp', '#15803D')}`),
    }));
  }
  return ok;
}

const sendOrderAlert = (o) => quietly('Shop order alert', () => sendMail({
  to: alertTo(),
  subject: oneLine(`New shop order ${o.orderNumber}: ${o.customer.name} (Rs ${Number(o.total).toLocaleString('en-IN')})`),
  html: layout(`${o.items.length} item(s)`, `
    ${heading(`Shop order ${o.orderNumber}`)}
    ${rows([['Customer', o.customer.name], ['Phone', o.customer.phone], ['Email', o.customer.email], ['Address', o.customer.address]])}
    ${heading('Items')}${rows(o.items.map(i => [`${i.qty} x`, `${i.name}${i.shopName ? ` (${i.shopName})` : ''} - Rs ${(i.price * i.qty).toLocaleString('en-IN')}`]))}
    <p style="font-size:17px;"><strong>Total: Rs ${esc(Number(o.total).toLocaleString('en-IN'))}</strong> (pay on delivery)</p>
    ${button(`tel:+${digits(o.customer.phone)}`, 'Call customer')}`),
}));

// ---------- Customer emails ----------
/** Booking confirmation with a PDF. Throws if it can't be sent (the caller tells the customer honestly). */
async function sendBookingInvoice(b, to) {
  const data = typeof b.toObject === 'function' ? b.toObject() : b;
  const pdf = await generateBookingInvoicePDF(data);
  const r = await sendMail({
    to,
    subject: `Pickup booked - AWB ${data.awb} - Sai International`,
    html: layout(`Your tracking number is ${data.awb}`, `
      <p>Dear ${esc(data.senderName)},</p>
      <p>Your pickup is booked. Keep this number to track your parcel:</p>
      ${awbBox(data.awb)}
      <p style="text-align:center;margin:0 0 24px;">${button(trackLink(data.awb), 'Track your parcel')}</p>
      ${heading('Pickup')}${rows([['When', [data.pickupDate || 'Earliest available', data.pickupTimeSlot].filter(Boolean).join(', ')], ['From', data.senderAddress], ['Phone', data.senderPhone], ['Branch', data.branchZone]])}
      ${heading('Delivery')}${rows([['To', data.receiverName], ['Phone', data.receiverPhone], ['Address', data.receiverAddress], ['Country', data.destCountry]])}
      <p>Our pickup partner will weigh the parcel at your door. The final price is set then, and you get a GST invoice when you pay.</p>
      <p>Need to change something? ${button(`tel:${C.PHONE_LINK}`, 'Call us', '#334155')}${button(`https://wa.me/${C.WHATSAPP}`, 'WhatsApp', '#15803D')}</p>`),
    attachments: [{ filename: `Sai_Booking_${data.awb}.pdf`, content: pdf, contentType: 'application/pdf' }],
  });
  console.log(`✉️ Booking confirmation sent (${r.id || 'ok'})`);
  return true;
}

/** Counter booking: sender and receiver each get their own email (they never see each other's address). */
async function sendShipmentCreatedEmail(s, senderEmail, receiverEmail) {
  const people = [...new Set([senderEmail, receiverEmail].filter(isEmail).map(e => e.trim().toLowerCase()))];
  const results = await Promise.all(people.map(to => quietly('Shipment email', () => sendMail({
    to,
    subject: `Parcel booked - AWB ${s.awb} - Sai International`,
    html: layout(`Tracking number ${s.awb}`, `
      <p>Dear customer,</p>
      <p>A parcel from <strong>${esc(s.sender)}</strong> to <strong>${esc(s.receiver)}</strong> is booked with Sai International.</p>
      ${awbBox(s.awb, 'Tracking number (AWB)')}
      <p style="text-align:center;">${button(trackLink(s.awb), 'Track the parcel')}</p>
      ${rows([['Contents', s.contents], ['Booked on', istTime(s.createdAt || new Date())]])}`),
  }))));
  return results.length > 0 && results.every(Boolean);
}

/** Password reset link (30 minutes, one use). */
const sendPasswordResetEmail = (to, name, link) => quietly('Password reset email', () => sendMail({
  to,
  subject: 'Reset your Sai International password',
  html: layout('This link works for 30 minutes.', `
    <p>Dear ${esc(name || 'customer')},</p>
    <p>You asked to reset your password. Choose a new one here:</p>
    <p>${button(link, 'Choose a new password')}</p>
    <p>The link works once, for 30 minutes. If you did not ask for this, ignore this email; your password stays the same.</p>`),
}));

/** Owner's test from Admin > Settings. Throws with the real reason. */
const sendTestEmail = (to) => sendMail({
  to,
  subject: 'Test email from Sai International',
  html: layout('Email is working.', `<p><strong>Email is working.</strong></p><p>Sent from your Sai admin panel on ${esc(istTime())}. Customers will now receive booking confirmations and password reset links.</p>`),
});

async function verifySMTP() {
  const r = await checkConnection();
  console[r.ok ? 'log' : 'warn'](`${r.ok ? '✅' : '⚠️ '} Email: ${r.message}`);
  return r.ok;
}

module.exports = {
  isConfigured, checkConnection, verifySMTP, sendTestEmail,
  sendBookingAlert, sendContactAlert, sendBookingInvoice, sendOrderAlert, sendShipmentCreatedEmail, sendPasswordResetEmail,
};
