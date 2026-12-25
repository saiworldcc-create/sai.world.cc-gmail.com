const { cleanAwb } = require('../utils/awb');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const LedgerTransaction = require('../models/LedgerTransaction');

/**
 * Online payments (Razorpay).
 *
 * Security rules:
 *  - Nothing is ever marked "Paid" unless Razorpay itself confirms the payment.
 *  - The paid amount and the AWB come from Razorpay's own order record, never from the browser.
 *  - Without real Razorpay keys, online payment is switched off (503) — no sandbox shortcuts.
 */
const KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';
const isConfigured = () => Boolean(KEY_ID && KEY_SECRET && !/mock|dummy/i.test(KEY_ID + KEY_SECRET));

let razorpay = null;
const client = () => {
  if (!razorpay) razorpay = new Razorpay({ key_id: KEY_ID, key_secret: KEY_SECRET });
  return razorpay;
};

const NOT_AVAILABLE = {
  success: false,
  code: 'PAYMENTS_DISABLED',
  message: 'Online payment is not available yet. Please pay at pickup (cash or UPI to the driver).',
};

const MAX_AMOUNT_INR = 500000;

// What the customer owes for a booking (incl. GST): the weighed price from pickup, else the booked quote
const amountDue = (booking) => {
  const weighed = Number(booking?.pickupDetails?.amount);
  if (Number.isFinite(weighed) && weighed > 0) return Math.round(weighed);
  const quoted = Number(booking?.quotedPrice);
  return Number.isFinite(quoted) && quoted > 0 ? Math.round(quoted) : 0;
};

exports.createOrder = async (req, res) => {
  if (!isConfigured()) return res.status(503).json(NOT_AVAILABLE);
  try {
    const awb = cleanAwb(req.body.awb).slice(0, 40);
    let amount = Number(req.body.amount);
    if (awb) {
      // Paying for a booking: the amount is the booking's own price, never what the browser sends
      const Booking = require('../models/Booking');
      const booking = await Booking.findOne({ awb });
      if (!booking) return res.status(404).json({ success: false, message: 'No booking found for this AWB.' });
      if (booking.paymentStatus === 'Paid') return res.status(409).json({ success: false, message: 'This booking is already paid.' });
      amount = amountDue(booking);
      if (!amount) {
        return res.status(409).json({ success: false, message: 'The price for this parcel is set when it is weighed at pickup. Please pay the driver, or pay online after pickup.' });
      }
    }
    if (!Number.isFinite(amount) || amount < 1 || amount > MAX_AMOUNT_INR) {
      return res.status(400).json({ success: false, message: `Amount must be between ₹1 and ₹${MAX_AMOUNT_INR.toLocaleString('en-IN')}.` });
    }

    const order = await client().orders.create({
      amount: Math.round(amount * 100), // paise, whole number
      currency: 'INR',
      receipt: (awb || `sai_${Date.now()}`).slice(0, 40),
      notes: awb ? { awb } : {},
    });

    res.json({ success: true, keyId: KEY_ID, order: { id: order.id, amount: order.amount, currency: order.currency } });
  } catch (err) {
    console.error('Error creating payment order:', err?.error || err);
    res.status(502).json({ success: false, message: 'Could not start the payment. Please try again.' });
  }
};

exports.verifyPayment = async (req, res) => {
  if (!isConfigured()) return res.status(503).json(NOT_AVAILABLE);
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Missing payment verification parameters.' });
    }

    // 1. Signature check (constant-time compare).
    const expected = crypto.createHmac('sha256', KEY_SECRET).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(String(razorpay_signature));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(400).json({ success: false, message: 'Invalid payment signature. Verification failed.' });
    }

    // 2. Ask Razorpay what was really paid.
    const payment = await client().payments.fetch(razorpay_payment_id);
    if (payment.order_id !== razorpay_order_id || !['captured', 'authorized'].includes(payment.status)) {
      return res.status(400).json({ success: false, message: 'Payment was not completed.' });
    }
    const order = await client().orders.fetch(razorpay_order_id);
    const awb = order?.notes?.awb;
    const paidAmount = payment.amount / 100;

    let updatedBooking = null;
    if (awb) {
      const Booking = require('../models/Booking');
      const booking = await Booking.findOne({ awb });
      const due = amountDue(booking);
      // Mark Paid only when the full amount due was paid
      if (booking && due && paidAmount + 0.5 >= due) {
        updatedBooking = await Booking.findOneAndUpdate(
          { awb },
          { $set: { paymentStatus: 'Paid', paymentAmount: paidAmount } },
          { new: true }
        );
      } else if (booking) {
        console.warn(`Payment ${payment.id} for ${awb}: paid ₹${paidAmount}, due ₹${due}. Not marked Paid.`);
        await Booking.updateOne({ awb }, { $set: { paymentAmount: paidAmount } });
      }
    }

    res.json({
      success: true,
      message: 'Payment verified and recorded successfully',
      payment: { id: payment.id, orderId: payment.order_id, amount: paidAmount, method: payment.method, awb: awb || null },
      booking: updatedBooking ? { awb: updatedBooking.awb, paymentStatus: updatedBooking.paymentStatus } : null,
    });
  } catch (err) {
    console.error('Payment verify error:', err?.error || err);
    res.status(500).json({ success: false, message: 'Server error during payment verification.' });
  }
};

// Escrow release for e-commerce vendor ledger entries (called after delivery).
exports.releaseEscrow = async (referenceId) => {
  try {
    const transaction = await LedgerTransaction.findOneAndUpdate(
      { referenceId, status: 'Pending' },
      { $set: { status: 'Completed', description: `Escrow Released - Delivery Confirmed (${referenceId})` } },
      { new: true }
    );
    if (transaction) console.log(`💰 Escrow released for ${referenceId}.`);
  } catch (err) {
    console.error('Failed to release escrow:', err);
  }
};
