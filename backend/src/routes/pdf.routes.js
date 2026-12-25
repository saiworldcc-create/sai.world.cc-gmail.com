const express = require('express');
const router = express.Router();
const pdfController = require('../controllers/pdf.controller');
const jwt = require('jsonwebtoken');
const { protect } = require('../middleware/auth');

// Shipping label (has full names, phones and addresses): Sai staff, or the customer who booked this parcel
async function staffOrOwner(req, res, next) {
  const h = req.headers.authorization || '';
  let id = null;
  try { id = h.startsWith('Bearer ') ? jwt.verify(h.slice(7), process.env.JWT_SECRET).id : null; } catch (e) { id = null; }
  if (!id) return res.status(401).json({ success: false, message: 'Please log in to download the AWB.' });
  const Admin = require('../models/Admin');
  const admin = await Admin.findById(id).select('_id isActive').lean().catch(() => null);
  if (admin && admin.isActive !== false) return protect(req, res, next);
  const Booking = require('../models/Booking');
  const booking = await Booking.findOne({ awb: require('../utils/awb').cleanAwb(req.params.awb) }).select('user').lean().catch(() => null);
  if (booking && booking.user && String(booking.user) === String(id)) return next();
  return res.status(404).json({ success: false, message: 'No AWB found for your account with this number.' });
}

router.get('/awb/:awb', staffOrOwner, pdfController.generateAWB);

module.exports = router;
