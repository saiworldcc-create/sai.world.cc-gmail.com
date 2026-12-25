const escapeRegex = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const { OAuth2Client } = require('google-auth-library');
const crypto = require('crypto');
const User = require('../models/User');
const Booking = require('../models/Booking');

function signToken(id) {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

exports.dumpVendors = async (req, res) => {
  try {
    const vendors = await User.find({ role: 'vendor' }).select('+password');
    const out = vendors.map(v => ({ email: v.email, name: v.name, shopId: v.shopId }));
    res.json(out);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.registerUser = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ success: false, errors: errors.array() });

  try {
    const { name, password, phone } = req.body;
    const email = String(req.body.email || '').trim().toLowerCase();
    // Same address in any upper/lower case is the same account
    const existingUser = await User.findOne({ email: { $regex: new RegExp(`^${escapeRegex(email)}$`, 'i') } });
    if (existingUser) return res.status(400).json({ success: false, message: 'Email already registered' });

    const user = await User.create({ name, email, password, phone });
    const token = signToken(user._id);

    res.status(201).json({
      success: true,
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role, shopId: user.shopId }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.loginUser = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ success: false, errors: errors.array() });

  try {
    const { password } = req.body;
    const email = String(req.body.email || '').trim();
    // escapeRegex: a "+" or "." in the address is matched literally (before, "+" broke the search)
    const user = await User.findOne({ email: { $regex: new RegExp(`^${escapeRegex(email)}$`, 'i') } }).select('+password');
    if (!user) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const isMatch = await user.comparePassword(password);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid credentials' });
    if (user.isActive === false) return res.status(403).json({ success: false, message: 'This account has been switched off. Please contact the Sai office.' });

    const token = signToken(user._id);
    res.json({
      success: true,
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role, shopId: user.shopId }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.googleLogin = async (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ success: false, message: 'No token provided' });

  try {
    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const { sub: googleId, email, name, picture: avatar } = payload;

    let user = await User.findOne({ email });

    if (user) {
      if (!user.googleId) {
        user.googleId = googleId;
        user.avatar = avatar;
        await user.save();
      }
    } else {
      const randomPassword = crypto.randomBytes(16).toString('hex');
      user = await User.create({
        name,
        email,
        password: randomPassword,
        googleId,
        avatar
      });
    }

    const jwtToken = signToken(user._id);

    res.status(200).json({
      success: true,
      token: jwtToken,
      user: { id: user._id, name: user.name, email: user.email, avatar: user.avatar, role: user.role, shopId: user.shopId }
    });
  } catch (err) {
    console.error('Google Auth Error:', err);
    res.status(401).json({ success: false, message: 'Google authentication failed' });
  }
};

exports.getMe = (req, res) => {
  res.json({ success: true, user: req.user });
};

// ---------- Profile & saved addresses (signed-in customer) ----------
const PIN_RE = /^[1-9][0-9]{5}$/;
const ADDRESS_LABELS = ['Home', 'Office', 'Other'];
const MAX_ADDRESSES = 5;
const clean = (v, max) => String(v || '').trim().slice(0, max);
const publicUser = (u) => ({
  _id: u._id, name: u.name, email: u.email, phone: u.phone || '', role: u.role, avatar: u.avatar,
  savedAddresses: (u.savedAddresses || []).map(a => ({ _id: a._id, label: a.label, address: a.address, city: a.city, postalCode: a.postalCode, country: a.country })),
});

exports.updateMe = async (req, res) => {
  try {
    const name = clean(req.body.name, 80);
    const phone = clean(req.body.phone, 20);
    if (!name) return res.status(400).json({ success: false, message: 'Name is required.' });
    if (phone && !/^\+?[0-9][0-9\s-]{6,18}$/.test(phone)) return res.status(400).json({ success: false, message: 'Enter a valid phone number.' });
    req.user.name = name;
    req.user.phone = phone;
    await req.user.save();
    res.json({ success: true, user: publicUser(req.user) });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ success: false, message: 'Could not save your details.' });
  }
};

exports.addAddress = async (req, res) => {
  try {
    const label = ADDRESS_LABELS.includes(req.body.label) ? req.body.label : 'Other';
    const address = clean(req.body.address, 200);
    const city = clean(req.body.city, 60);
    const postalCode = clean(req.body.postalCode, 6);
    if (!address) return res.status(400).json({ success: false, message: 'Enter the address.' });
    if (!PIN_RE.test(postalCode)) return res.status(400).json({ success: false, message: 'Enter a valid 6-digit PIN code.' });
    if ((req.user.savedAddresses || []).length >= MAX_ADDRESSES) {
      return res.status(400).json({ success: false, message: `You can save up to ${MAX_ADDRESSES} addresses. Remove one first.` });
    }
    req.user.savedAddresses.push({ label, address, city, postalCode, country: 'India' });
    await req.user.save();
    res.json({ success: true, user: publicUser(req.user) });
  } catch (err) {
    console.error('Add address error:', err);
    res.status(500).json({ success: false, message: 'Could not save the address.' });
  }
};

exports.deleteAddress = async (req, res) => {
  try {
    const before = req.user.savedAddresses.length;
    req.user.savedAddresses = req.user.savedAddresses.filter(a => String(a._id) !== String(req.params.id));
    if (req.user.savedAddresses.length === before) return res.status(404).json({ success: false, message: 'Address not found.' });
    await req.user.save();
    res.json({ success: true, user: publicUser(req.user) });
  } catch (err) {
    console.error('Delete address error:', err);
    res.status(500).json({ success: false, message: 'Could not remove the address.' });
  }
};

exports.getUserShipments = async (req, res) => {
  try {
    const bookings = await Booking.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, data: bookings });
  } catch (err) {
    console.error('Fetch user shipments error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};


// ---------- Forgot / reset password (by email link) ----------
const SENT_MSG = 'If an account exists for this email, we have sent a link to reset the password. Please check your inbox (and spam folder).';

exports.forgotPassword = async (req, res) => {
  try {
    const email = String(req.body.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(email)) return res.status(400).json({ success: false, message: 'Please enter a valid email.' });
    const { sendPasswordResetEmail, isConfigured } = require('../services/emailService');
    if (!isConfigured()) {
      return res.status(503).json({ success: false, message: 'We cannot send emails right now. Please call or WhatsApp us on 90599 49365 and we will reset it for you.' });
    }
    const user = await User.findOne({ email: { $regex: new RegExp(`^${escapeRegex(email)}$`, 'i') } });
    // Same answer whether or not the account exists (so nobody can test which emails are customers)
    if (!user) return res.json({ success: true, message: SENT_MSG });

    const code = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = crypto.createHash('sha256').update(code).digest('hex');
    user.resetTokenExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    const site = (process.env.FRONTEND_URL || 'https://saiexpresscourier.com').replace(/\/$/, '');
    const link = `${site}/reset-password?email=${encodeURIComponent(user.email)}&code=${code}`;
    await sendPasswordResetEmail(user.email, user.name, link);
    return res.json({ success: true, message: SENT_MSG });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ success: false, message: 'Could not send the reset email. Please try again or call us.' });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const email = String(req.body.email || '').trim();
    const code = String(req.body.code || '');
    const password = String(req.body.password || '');
    if (password.length < 8) return res.status(400).json({ success: false, message: 'Please choose a password of at least 8 characters.' });
    if (!/^[a-f0-9]{64}$/.test(code)) return res.status(400).json({ success: false, message: 'This reset link is not valid. Please ask for a new one.' });

    const user = await User.findOne({ email: { $regex: new RegExp(`^${escapeRegex(email)}$`, 'i') } }).select('+resetTokenHash +resetTokenExpires');
    const hash = crypto.createHash('sha256').update(code).digest('hex');
    const ok = user && user.resetTokenHash && user.resetTokenExpires && user.resetTokenExpires > new Date()
      && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(user.resetTokenHash));
    if (!ok) return res.status(400).json({ success: false, message: 'This reset link has expired or was already used. Please ask for a new one.' });

    user.password = password;
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    user.passwordChangedAt = new Date(); // logs out every other device
    await user.save();
    return res.json({ success: true, message: 'Your password has been changed. Please log in with the new password.' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ success: false, message: 'Could not change the password. Please try again.' });
  }
};
