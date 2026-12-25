const { validationResult } = require('express-validator');
const Booking = require('../models/Booking');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Shipment = require('../models/Shipment');
const { sendBookingAlert, sendBookingInvoice } = require('../services/emailService');
const jwt = require('jsonwebtoken');

const { newAwb } = require('../utils/awb');
exports.createBooking = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ success: false, errors: errors.array() });

  try {
    const { senderName, senderPhone, senderAddress, branchZone, pickupDate, pickupTimeSlot, destCountry, receiverName, receiverPhone, itemCategory, estimatedWeight, specialInstructions, serviceBrand, quotedPrice } = req.body;
    const allowedServices = ['Sai Exp', 'Sai Priority', 'Sai Self', 'dom-express', 'dom-standard'];
    const pinStr = String(req.body.receiverPin || '').trim();
    const safePin = /^[1-9][0-9]{5}$/.test(pinStr) ? pinStr : undefined;
    const senderPinStr = String(req.body.senderPin || '').trim();
    const safeSenderPin = /^[1-9][0-9]{5}$/.test(senderPinStr) ? senderPinStr : undefined;
    const safeService = allowedServices.includes(serviceBrand) ? serviceBrand : '';
    const priceNum = Number(quotedPrice);
    const safePrice = Number.isFinite(priceNum) && priceNum >= 0 ? Math.round(priceNum) : undefined;
    const safeReceiverAddress = String(req.body.receiverAddress || '').trim().slice(0, 500);
    // Who is booking? A logged-in customer gets the booking in their account.
    // A staff login (admin) is never linked; an expired login is reported instead of silently booking as a guest.
    let owner = null;
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      let decoded = null;
      try { decoded = jwt.verify(auth.slice(7), process.env.JWT_SECRET); } catch (e) { decoded = null; }
      if (!decoded) {
        return res.status(401).json({ success: false, message: 'Your login has expired. Please log in again (your details are kept) or book as a guest.' });
      }
      const userDoc = await User.findById(decoded.id).select('email role');
      if (userDoc && ['customer', 'vendor'].includes(userDoc.role)) owner = userDoc;
    }
    // Confirmation email: the account's email, or (for guests) the email typed in the booking form
    const typedEmail = typeof req.body.senderEmail === 'string' && /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(req.body.senderEmail.trim()) ? req.body.senderEmail.trim() : null;
    const userEmail = (owner && owner.email) || typedEmail;

    const awb = await newAwb();

    const b = req.body || {};
    const emailOk = (v) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(v.trim()) && v.length <= 200;
    const n = (v, max) => { const x = Number(v); return Number.isFinite(x) && x > 0 && x <= max ? x : undefined; };
    const extra = {
      senderEmail: emailOk(b.senderEmail) ? b.senderEmail.trim().toLowerCase() : undefined,
      packaging: b.packaging === 'vacuum' ? 'vacuum' : 'standard',
      paymentPreference: b.paymentPreference === 'online' ? 'online' : 'at_pickup',
      declaredWeight: n(b.declaredWeight, 1000),
      declaredDims: b.declaredDims ? { length: n(b.declaredDims.length, 300), width: n(b.declaredDims.width, 300), height: n(b.declaredDims.height, 300) } : undefined,
    };
    const booking = await Booking.create({
      ...extra,
      user: owner ? owner._id : undefined,
      awb, senderName, senderPhone, senderAddress, branchZone: branchZone || 'Kadapa Main',
      pickupDate: pickupDate || '', pickupTimeSlot: pickupTimeSlot || 'Morning (09:00 AM – 12:00 PM)',
      destCountry, receiverName, receiverPhone, receiverAddress: safeReceiverAddress, itemCategory: itemCategory || 'NRI Food & Pickles',
      estimatedWeight: estimatedWeight || '5–10 kg', specialInstructions: specialInstructions || '',
      serviceBrand: safeService, quotedPrice: safePrice, receiverPin: safePin, senderPin: safeSenderPin,
    });

    sendBookingAlert(booking).catch(err => console.error('Booking email alert error:', err.message));
    // Tell the customer the truth about the confirmation email: sent, not sent, or still going out
    let emailStatus = 'none';
    if (userEmail) {
      const sending = sendBookingInvoice(booking, userEmail).then(() => 'sent', err => { console.error('Booking confirmation email error:', err.message); return 'failed'; });
      emailStatus = await Promise.race([sending, new Promise(r => setTimeout(() => r('sending'), 7000).unref())]);
    }

    Notification.create({
      title: 'New Pickup Booking', message: `${booking.senderName} booked a pickup to ${booking.destCountry}`,
      type: 'pickup', link: '/admin/bookings'
    }).catch(err => console.error('Failed to create notification:', err));

    return res.status(201).json({
      success: true, message: 'Pickup booking confirmed!',
      data: { awb: booking.awb, status: booking.status, senderName: booking.senderName, senderPhone: booking.senderPhone, branchZone: booking.branchZone, destCountry: booking.destCountry, emailStatus, emailedTo: ['sent', 'sending'].includes(emailStatus) ? userEmail : null },
    });
  } catch (err) {
    console.error('Booking error:', err);
    return res.status(500).json({ success: false, message: 'Server error. Please try again.' });
  }
};

exports.getAllBookings = async (req, res) => {
  try {
    const bookings = await Booking.find().sort({ createdAt: -1 });
    res.json({ success: true, bookings });
  } catch (err) {
    console.error('Fetch bookings error:', err);
    res.status(500).json({ success: false, message: 'Server error fetching bookings.' });
  }
};

exports.updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });

    const allowed = ['Pending', 'Confirmed', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Cancelled'];
    if (!allowed.includes(status)) return res.status(400).json({ success: false, message: 'Please choose a status from the list.' });
    booking.status = status;
    await booking.save();

    // Keep the parcel record (and so the tracking page) in step with the booking
    const { STATUS_STAGE } = require('../utils/status');
    const shipment = await Shipment.findOne({ awb: booking.awb });
    if (shipment && status in STATUS_STAGE && shipment.status !== status) {
      shipment.status = status;
      if (STATUS_STAGE[status]) shipment.stage = STATUS_STAGE[status];
      (shipment.history || []).forEach(h => { h.active = false; });
      shipment.history = [{ status, time: require('../utils/time').istTime(), location: 'Sai International', completed: true, active: true }, ...(shipment.history || [])];
      await shipment.save();
    }
    res.json({ success: true, message: `Booking status updated to ${status}.`, booking });
  } catch (err) {
    console.error('Update booking error:', err);
    res.status(500).json({ success: false, message: 'Server error updating booking.' });
  }
};

exports.sendEmailInvoice = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ success: false, errors: errors.array() });

  try {
    const { awb, email } = req.body;
    const booking = await Booking.findOne({ awb: String(awb) });
    // Only the customer who made the booking can have its invoice emailed (same answer either way, so AWBs can't be probed)
    if (!booking || !booking.user || String(booking.user) !== String(req.user._id)) {
      return res.status(404).json({ success: false, message: 'Booking not found for this AWB.' });
    }

    await sendBookingInvoice(booking, email);
    return res.json({ success: true, message: `Invoice email sent successfully to ${email}` });
  } catch (err) {
    console.error('Email invoice error:', err);
    return res.status(500).json({ success: false, message: err.code === 'EMAIL_OFF' ? 'We cannot send emails right now. Please save your AWB number.' : 'The email could not be sent. Please try again.' });
  }
};

// Office assigns a pickup booking to a driver (driverId empty = back to all drivers)
exports.assignBooking = async (req, res) => {
  try {
    const { driverId } = req.body || {};
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
    if (['Delivered', 'Cancelled'].includes(booking.status)) {
      return res.status(400).json({ success: false, message: `This booking is already ${booking.status.toLowerCase()}.` });
    }

    let driver = null;
    if (driverId) {
      driver = await User.findById(driverId);
      if (!driver || driver.role !== 'delivery_partner') {
        return res.status(400).json({ success: false, message: 'Please choose a valid driver.' });
      }
    }

    booking.assignedTo = driver ? driver._id : null;
    await booking.save();
    // Keep the parcel's shipment record (if it was already picked up) with the same driver
    await Shipment.updateOne({ awb: booking.awb }, { $set: { assignedTo: booking.assignedTo } })
      .catch(err => console.error('Sync shipment driver error:', err.message));

    res.json({
      success: true,
      message: driver ? `Assigned to ${driver.name}.` : 'Booking is open to all drivers again.',
      data: booking,
    });
  } catch (err) {
    console.error('Assign booking error:', err);
    res.status(500).json({ success: false, message: 'Server error assigning the booking.' });
  }
};
