/**
 * Sends email in one of two ways:
 *  1. Brevo web API (BREVO_API_KEY)      -> works everywhere, including Render's free plan.
 *  2. SMTP, e.g. Gmail app password      -> Render's FREE plan blocks SMTP ports 25/465/587, so
 *     (SMTP_USER + SMTP_PASS)               this needs a paid Render plan or another host.
 * Nothing set up (or SMTP_PROVIDER=mock)  -> nothing is sent, and the app says so honestly.
 */
const nodemailer = require('nodemailer');
const { NAME } = require('../config/company');

const isReal = (v) => Boolean(v) && !/^(your|replace|changeme|xxx|SG\.(REP|Sta))/i.test(v);

function provider() {
  if (isReal(process.env.BREVO_API_KEY)) return 'brevo';
  if (process.env.SMTP_PROVIDER === 'mock') return 'none';
  if (isReal(process.env.SMTP_USER) && isReal(process.env.SMTP_PASS)) return 'smtp';
  return 'none';
}
const isConfigured = () => provider() !== 'none';

// "Name <a@b.com>" -> { name, email }
function parseAddress(value) {
  const m = /^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/.exec(value || '');
  return m ? { name: m[1].trim() || NAME, email: m[2].trim() } : { name: NAME, email: String(value || '').trim() };
}
const fromAddress = () => parseAddress(process.env.EMAIL_FROM || process.env.SMTP_USER || '');

let transporter = null;
function smtp() {
  if (!transporter) {
    const port = parseInt(process.env.SMTP_PORT || '465', 10);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465, // 465 = encrypted from the start; 587 = switches to encryption (STARTTLS)
      requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: String(process.env.SMTP_PASS).replace(/\s+/g, '') }, // Gmail shows app passwords with spaces
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    });
  }
  return transporter;
}

function fail(message, code) { return Object.assign(new Error(message), { code }); }

/** Send one email to one person. Throws when it could not be sent. */
async function sendMail({ to, subject, html, attachments = [], replyTo }) {
  const how = provider();
  if (how === 'none') throw fail('Email is not set up on this server.', 'EMAIL_OFF');
  const from = fromAddress();

  if (how === 'smtp') {
    const info = await smtp().sendMail({ from: { name: from.name, address: from.email }, to, subject, html, attachments, replyTo });
    return { id: info.messageId };
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: from,
      to: [{ email: to }],
      subject,
      htmlContent: html,
      ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      ...(attachments.length ? { attachment: attachments.map(a => ({ name: a.filename, content: Buffer.from(a.content).toString('base64') })) } : {}),
    }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw fail(body.message || `Email service answered ${res.status}`, body.code || 'BREVO_ERROR');
  return { id: body.messageId };
}

/** Check the login without sending anything. */
async function checkConnection() {
  const how = provider();
  if (how === 'none') return { ok: false, provider: how, message: 'Email is not set up. Add BREVO_API_KEY and EMAIL_FROM on Render.' };
  try {
    if (how === 'smtp') await smtp().verify();
    else {
      const r = await fetch('https://api.brevo.com/v3/account', { headers: { 'api-key': process.env.BREVO_API_KEY }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw fail(r.status === 401 ? 'The Brevo key is not correct.' : `Brevo answered ${r.status}`, 'BREVO_ERROR');
    }
    return { ok: true, provider: how, from: fromAddress().email, message: 'Email login works.' };
  } catch (err) {
    return { ok: false, provider: how, from: fromAddress().email, message: explain(err) };
  }
}

/** Plain-language reason for the owner. */
function explain(err) {
  const text = `${err.code || ''} ${err.message || ''}`;
  if (/EMAIL_OFF/.test(text)) return 'Email is not set up. Add BREVO_API_KEY and EMAIL_FROM on Render.';
  if (/EAUTH|535|Invalid login/i.test(text)) return 'The email password is not accepted. For Gmail, create a new App Password.';
  if (/ETIMEDOUT|ECONNECTION|ESOCKET|ECONNREFUSED|timeout/i.test(text)) return 'The server cannot reach the email service. Render\'s free plan blocks Gmail/SMTP: use a Brevo key instead.';
  return err.message;
}

module.exports = { sendMail, checkConnection, isConfigured, provider, explain, parseAddress };
