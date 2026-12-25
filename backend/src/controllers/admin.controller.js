const { istTime } = require('../utils/time');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const Admin = require('../models/Admin');
const User = require('../models/User');
const Booking = require('../models/Booking');
const Shipment = require('../models/Shipment');
const ContactMessage = require('../models/ContactMessage');
const Notification = require('../models/Notification');
const AppSetting = require('../models/AppSetting');
const { sendShipmentCreatedEmail } = require('../services/emailService');
const fs = require('fs');
const path = require('path');

function signToken(id) {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}

exports.loginAdmin = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ success: false, errors: errors.array() });

  try {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ email }).select('+password');
    if (!admin || !admin.isActive) return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    const isMatch = await admin.comparePassword(password);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    admin.lastLogin = new Date();
    await admin.save({ validateBeforeSave: false });

    const token = signToken(admin._id);
    return res.json({ success: true, token, admin: { id: admin._id, name: admin.name, email: admin.email, role: admin.role } });
  } catch (err) {
    console.error('Admin login error:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

exports.getMe = (req, res) => {
  res.json({ success: true, admin: req.admin });
};

exports.getStats = async (req, res) => {
  try {
    const totalBookings = await Booking.countDocuments();
    // Active = not delivered (stage 5) and not cancelled, whatever wording the status has
    const activeShipments = await Shipment.countDocuments({ stage: { $lt: 5 }, status: { $nin: ['Cancelled'] } });
    const totalShipments = await Shipment.countDocuments();
    const unreadMessages = await ContactMessage.countDocuments({ read: { $ne: true } });
    const recentBookings = await Booking.find().sort({ createdAt: -1 }).limit(5);

    res.json({ success: true, stats: { totalBookings, activeShipments, totalShipments, unreadMessages, recentBookings } });
  } catch (err) {
    console.error('Stats error:', err);
    res.status(500).json({ success: false, message: 'Server error fetching stats.' });
  }
};

exports.getNotifications = async (req, res) => {
  try {
    let notifications = await Notification.find().sort({ createdAt: -1 }).limit(20);
    notifications = notifications.map(n => {
      const doc = n.toObject();
      doc.isRead = doc.readBy && doc.readBy.some(id => id.toString() === req.admin._id.toString());
      return doc;
    });
    const unreadCount = notifications.filter(n => !n.isRead).length;
    res.json({ success: true, notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.markNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany({ readBy: { $ne: req.admin._id } }, { $push: { readBy: req.admin._id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.changePassword = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ success: false, errors: errors.array() });

  try {
    const admin = await Admin.findById(req.admin._id).select('+password');
    const isMatch = await admin.comparePassword(req.body.currentPassword);
    if (!isMatch) return res.status(400).json({ success: false, message: 'Current password is incorrect.' });

    admin.password = req.body.newPassword;
    await admin.save();
    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

exports.getCustomers = async (req, res) => {
  try {
    // Customers only (drivers are on the Staff screen, sellers on E-Commerce)
    const customers = await User.find({ role: 'customer' }).select('-password').sort({ createdAt: -1 });
    res.json({ success: true, customers });
  } catch (err) {
    console.error('Fetch customers error:', err);
    res.status(500).json({ success: false, message: 'Server error fetching customers.' });
  }
};

exports.getStaff = async (req, res) => {
  try {
    const admins = await Admin.find().select('-password -displayPassword').sort({ createdAt: -1 }).lean();
    // Drivers log in to the driver app, so their accounts live with app users (role delivery_partner)
    const drivers = await User.find({ role: 'delivery_partner' }).select('name email phone isActive createdAt').sort({ createdAt: -1 }).lean();
    const staff = [
      ...admins.map(a => ({ ...a, kind: 'admin', isActive: a.isActive !== false })),
      ...drivers.map(d => ({ ...d, kind: 'driver', role: 'delivery-agent', isActive: d.isActive !== false })),
    ];
    res.json({ success: true, staff });
  } catch (err) {
    console.error('Fetch staff error:', err);
    res.status(500).json({ success: false, message: 'Server error fetching staff.' });
  }
};

exports.createStaff = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ success: false, errors: errors.array() });

  try {
    const { name, password, role, customRoleName } = req.body;
    const email = String(req.body.email || '').trim().toLowerCase();
    const taken = (await Admin.findOne({ email })) || (await User.findOne({ email }));
    if (taken) return res.status(400).json({ success: false, message: 'This email is already used by another account.' });

    let safe;
    if (role === 'delivery-agent') {
      // A driver: login for the driver app (not the admin panel)
      const phone = String(req.body.phone || '').trim();
      const driver = await User.create({ name, email, password, phone: phone || undefined, role: 'delivery_partner' });
      safe = { _id: driver._id, name: driver.name, email: driver.email, phone: driver.phone, role: 'delivery-agent', kind: 'driver', isActive: true };
    } else {
      const newStaff = await Admin.create({ name, email, password, role, customRoleName });
      safe = newStaff.toObject();
      delete safe.password;
      safe.kind = 'admin';
    }

    res.status(201).json({ success: true, message: 'Staff member created successfully.', staff: safe });
  } catch (err) {
    console.error('Create staff error:', err);
    res.status(500).json({ success: false, message: 'Server error creating staff.' });
  }
};

exports.updateStaff = async (req, res) => {
  try {
    const { name, email, role, customRoleName, password } = req.body;
    const staffId = req.params.id;
    const staff = await Admin.findById(staffId).select('+password');
    if (!staff) {
      // Driver account?
      const driver = await User.findOne({ _id: staffId, role: 'delivery_partner' }).select('+password');
      if (!driver) return res.status(404).json({ success: false, message: 'Staff member not found.' });
      if (email && email.toLowerCase() !== driver.email) {
        const e = email.trim().toLowerCase();
        if ((await Admin.findOne({ email: e })) || (await User.findOne({ email: e }))) return res.status(400).json({ success: false, message: 'Email already exists.' });
        driver.email = e;
      }
      if (name) driver.name = name;
      if (req.body.phone !== undefined) driver.phone = String(req.body.phone).trim();
      if (password) {
        if (String(password).length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
        driver.password = password;
        driver.passwordChangedAt = new Date(); // the driver's phone must log in again
      }
      await driver.save();
      return res.json({ success: true, message: password ? 'Driver updated. New password set.' : 'Driver updated.', staff: { _id: driver._id, name: driver.name, email: driver.email, phone: driver.phone, role: 'delivery-agent', kind: 'driver', isActive: driver.isActive !== false } });
    }

    if (email && email !== staff.email) {
      const existingUser = await Admin.findOne({ email });
      if (existingUser) return res.status(400).json({ success: false, message: 'Email already exists.' });
      staff.email = email;
    }

    if (name) staff.name = name;
    if (role) staff.role = role;
    if (customRoleName !== undefined) staff.customRoleName = customRoleName;
    if (password) {
      if (String(password).length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
      staff.password = password; // hashed by the model before saving
    }

    await staff.save();
    const safe = staff.toObject();
    delete safe.password;
    delete safe.displayPassword;
    res.json({ success: true, message: password ? 'Staff member updated. New password set.' : 'Staff member updated.', staff: safe });
  } catch (err) {
    console.error('Update staff error:', err);
    res.status(500).json({ success: false, message: 'Server error updating staff.' });
  }
};

// Switch a staff or driver login off (keeps their history) or back on
exports.setStaffActive = async (req, res) => {
  try {
    const isActive = Boolean(req.body.isActive);
    const id = req.params.id;
    if (String(id) === String(req.admin.id) && !isActive) return res.status(400).json({ success: false, message: 'You cannot switch off your own account.' });
    const admin = await Admin.findById(id);
    if (admin) {
      if (admin.role === 'super-admin' && !isActive) {
        const others = await Admin.countDocuments({ role: 'super-admin', isActive: true, _id: { $ne: admin._id } });
        if (!others) return res.status(400).json({ success: false, message: 'At least one super admin must stay active.' });
      }
      admin.isActive = isActive;
      await admin.save();
    } else {
      const driver = await User.findOne({ _id: id, role: 'delivery_partner' });
      if (!driver) return res.status(404).json({ success: false, message: 'Staff member not found.' });
      driver.isActive = isActive;
      await driver.save();
    }
    res.json({ success: true, message: isActive ? 'Account switched on.' : 'Account switched off. They can no longer log in.' });
  } catch (err) {
    console.error('Set staff active error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

exports.deleteStaff = async (req, res) => {
  try {
    const staffId = req.params.id;
    if (staffId === req.admin.id) return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
    await Admin.findByIdAndDelete(staffId);
    res.json({ success: true, message: 'Staff member deleted.' });
  } catch (err) {
    console.error('Delete staff error:', err);
    res.status(500).json({ success: false, message: 'Server error deleting staff.' });
  }
};

exports.getTempRates = async (req, res) => {
  try {
    const rates = await require('../services/rateStore').getRates();
    res.json({ success: true, rates });
  } catch (err) {
    console.error('Rates GET error:', err);
    res.status(500).json({ success: false, message: 'Could not load the price list.' });
  }
};

exports.getRates = async (req, res) => {
  try {
    const rates = await require('../services/rateStore').getRates();
    res.json({ success: true, rates });
  } catch (err) {
    console.error('Rates GET error:', err);
    res.status(500).json({ success: false, message: 'Could not load the price list.' });
  }
};

exports.updateRates = async (req, res) => {
  try {
    await require('../services/rateStore').saveRates(req.body);
    res.json({ success: true, message: 'Price list saved. New prices apply now.' });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ success: false, message: err.message });
    console.error('Rates save error:', err);
    res.status(500).json({ success: false, message: 'Could not save the price list.' });
  }
};

exports.getSettings = async (req, res) => {
  try {
    const settings = await AppSetting.find();
    res.json({ success: true, settings });
  } catch (err) {
    console.error('Fetch settings error:', err);
    res.status(500).json({ success: false, message: 'Server error fetching settings.' });
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const { key, value } = req.body;
    // Only known settings can be changed here (domestic prices have their own checked endpoint).
    if (key !== 'profitMargin') {
      return res.status(400).json({ success: false, message: 'This setting cannot be changed here.' });
    }
    const margin = Number(value);
    if (!Number.isFinite(margin) || margin < 0 || margin > 100) {
      return res.status(400).json({ success: false, message: 'Profit margin must be between 0 and 100%.' });
    }
    await AppSetting.findOneAndUpdate({ key }, { value: margin }, { upsert: true, new: true });
    res.json({ success: true, message: 'Setting updated successfully.' });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ success: false, message: 'Server error updating settings.' });
  }
};

exports.getShipments = async (req, res) => {
  try {
    const shipments = await Shipment.find().sort({ createdAt: -1 });
    res.json({ success: true, shipments });
  } catch (err) {
    console.error('Fetch shipments error:', err);
    res.status(500).json({ success: false, message: 'Server error fetching shipments.' });
  }
};

// Counter booking: a customer brings a parcel to a Sai branch. Everything the staff typed is saved
// (as a booking + a parcel record), the price comes from the server's price list, the AWB from the shared maker.
exports.createShipment = async (req, res) => {
  try {
    const b = req.body || {};
    const str = (v, max = 300) => String(v || '').trim().slice(0, max);
    const num = (v, max) => { const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) && n > 0 && n <= max ? n : 0; };

    const senderName = str(b.senderName, 120), receiverName = str(b.receiverName, 120);
    const senderPhone = str(b.senderPhone, 30), receiverPhone = str(b.receiverPhone, 30);
    const senderAddress = str(b.senderAddress, 500), receiverAddress = str(b.receiverAddress, 500);
    const destCountry = str(b.destination, 80);
    const actualWeight = num(b.weight, 1000);
    const serviceBrand = ['Sai Exp', 'Sai Priority', 'dom-express', 'dom-standard'].includes(b.serviceBrand) ? b.serviceBrand : '';
    const paymentMethod = { cash: 'cash', upi: 'upi', later: 'later' }[String(b.paymentMethod || '').toLowerCase()] || 'cash';

    const missing = [];
    if (!senderName) missing.push('sender name');
    if (!senderPhone) missing.push('sender phone');
    if (!receiverName) missing.push('receiver name');
    if (!receiverPhone) missing.push('receiver phone');
    if (receiverAddress.length < 8) missing.push('full delivery address');
    if (!destCountry) missing.push('destination country');
    if (!actualWeight) missing.push('weight');
    if (!serviceBrand) missing.push('service');
    if (missing.length) return res.status(400).json({ success: false, message: `Please fill in: ${missing.join(', ')}.` });

    const isIndia = /^india$/i.test(destCountry);
    const pin = (v) => (/^[1-9][0-9]{5}$/.test(str(v, 6)) ? str(v, 6) : undefined);
    const parcel = { actualWeight, length: num(b.length, 300), width: num(b.width, 300), height: num(b.height, 300), serviceBrand };
    const bookingLike = { destCountry, senderPin: pin(b.senderPin), receiverPin: pin(b.receiverPin) };
    if (isIndia && (!bookingLike.senderPin || !bookingLike.receiverPin)) {
      return res.status(400).json({ success: false, message: 'For parcels within India, enter both 6-digit PIN codes.' });
    }
    const { priceForBooking } = require('../services/pricing');
    const priced = await priceForBooking(bookingLike, parcel);
    if (!priced) return res.status(400).json({ success: false, message: 'There is no price for this service and destination in the price list. Choose another service, or update the price list.' });

    const { newAwb } = require('../utils/awb');
    const awb = await newAwb();

    // Staff files: photos and KYC (images or PDF, sent from the form as data links), stored with the booking
    const storageService = require('../services/storageService');
    const { looksLikeImage } = require('../middleware/imageUpload');
    const staffFiles = [];
    const files = [...(Array.isArray(b.kycFiles) ? b.kycFiles.map(f => ({ ...f, kind: 'kyc' })) : []),
      ...(Array.isArray(b.images) ? b.images.map((u, i) => ({ name: `photo-${i + 1}.jpg`, url: u, kind: 'photo' })) : [])].slice(0, 8);
    for (const f of files) {
      const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/.exec(String(f.url || ''));
      if (!m) continue;
      const buf = Buffer.from(m[2], 'base64');
      const isPdf = m[1] === 'application/pdf';
      if (buf.length > 4 * 1024 * 1024 || (isPdf ? buf.slice(0, 4).toString() !== '%PDF' : !looksLikeImage(buf))) continue;
      try {
        const up = await storageService.uploadFile(buf, `${awb}_${f.kind}_${str(f.name, 60) || 'file'}`, 'counter', m[1]);
        staffFiles.push({ name: str(f.name, 120) || f.kind, url: up.url, kind: f.kind });
      } catch (e) { console.warn('Counter file upload failed:', e.message); }
    }

    const branch = str(b.originHub, 120) || 'Kadapa Head Office';
    const booking = await Booking.create({
      awb, source: 'counter', status: 'Picked Up',
      senderName, senderPhone, senderEmail: str(b.senderEmail, 200) || undefined, senderAddress, branchZone: branch,
      receiverName, receiverPhone, receiverEmail: str(b.receiverEmail, 200) || undefined, receiverAddress, destCountry,
      senderPin: bookingLike.senderPin, receiverPin: bookingLike.receiverPin,
      itemCategory: str(b.items, 300) || 'Parcel', estimatedWeight: `${actualWeight} kg`,
      serviceBrand, quotedPrice: priced.amount,
      customsValue: num(b.customsValue, 100000000) || undefined, shipmentType: str(b.shipmentType, 120) || undefined,
      staffFiles,
      pickupDetails: { ...parcel, chargeableWeight: priced.chargeableWeight, amount: priced.amount, paymentMethod, priceSource: 'server',
        recordedAt: new Date(), recordedBy: req.admin?.email || 'counter' },
      paymentStatus: paymentMethod === 'later' ? 'Unpaid' : 'Paid',
      paymentAmount: paymentMethod === 'later' ? 0 : priced.amount,
    });

    const now = istTime();
    const shipment = await Shipment.create({
      awb, status: 'Received at Branch', stage: 2,
      sender: senderName, receiver: receiverName, contents: booking.itemCategory, carrier: 'Sai International',
      deadWeight: `${actualWeight} kg`,
      volWeight: parcel.length ? `${Math.round((parcel.length * parcel.width * parcel.height) / 5000 * 10) / 10} kg` : 'N/A',
      chargeableWeight: `${priced.chargeableWeight} kg`,
      origin: `${branch}${senderAddress ? ', ' + senderAddress : ''}`, destination: `${receiverAddress}, ${destCountry}`,
      eta: 'To be confirmed',
      history: [{ status: 'Received at Branch', time: now, location: branch, completed: true, active: true }],
    });

    await Notification.create({ type: 'order', title: 'Counter booking', message: `${awb} booked at ${branch} for ${senderName} (₹${priced.amount}).`, link: '/admin/shipments' }).catch(() => {});
    if (b.senderEmail || b.receiverEmail) sendShipmentCreatedEmail({ ...shipment.toObject(), carrier: 'Sai International' }, str(b.senderEmail, 200), str(b.receiverEmail, 200));

    res.status(201).json({
      success: true,
      data: {
        awb, createdAt: booking.createdAt, branch,
        senderName, senderPhone, senderAddress, receiverName, receiverPhone, receiverAddress, destination: destCountry,
        items: booking.itemCategory, serviceBrand, actualWeight, chargeableWeight: priced.chargeableWeight,
        price: { base: priced.base, gst: priced.gst, total: priced.amount },
        paymentMethod, paymentStatus: booking.paymentStatus, customsValue: booking.customsValue, shipmentType: booking.shipmentType,
        files: staffFiles.length,
      },
    });
  } catch (err) {
    console.error('Create shipment error:', err);
    res.status(500).json({ success: false, message: 'Server error creating shipment.' });
  }
};

// Staff: fill the form from a past customer (by phone number), from real bookings
exports.lookupPhone = async (req, res) => {
  try {
    const digits = String(req.query.phone || '').replace(/\D/g, '').slice(-10);
    if (digits.length < 10) return res.json({ success: true, data: null });
    const re = new RegExp(digits.split('').join('\\D*') + '$');
    const asSender = await Booking.findOne({ senderPhone: re }).sort({ createdAt: -1 }).select('senderName senderAddress senderEmail senderPin').lean();
    const asReceiver = await Booking.findOne({ receiverPhone: re }).sort({ createdAt: -1 }).select('receiverName receiverAddress receiverEmail receiverPin destCountry').lean();
    res.json({ success: true, data: { sender: asSender || null, receiver: asReceiver || null } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

exports.updateShipment = async (req, res) => {
  try {
    const awb = req.params.awb;
    const { status, location, newLog, exception } = req.body;
    const { STATUS_STAGE, BOOKING_STATUS } = require('../utils/status');
    const shipment = await Shipment.findOne({ awb });
    if (!shipment) return res.status(404).json({ success: false, message: 'Shipment not found' });

    if (status) {
      if (!(status in STATUS_STAGE)) return res.status(400).json({ success: false, message: 'Please choose a status from the list.' });
      shipment.status = status;
      if (STATUS_STAGE[status]) shipment.stage = STATUS_STAGE[status]; // stage always matches the status
      if (status === 'Exception') shipment.exception = { ...(shipment.exception || {}), isException: true, resolved: false };
      if (BOOKING_STATUS[status]) await Booking.updateOne({ awb }, { $set: { status: BOOKING_STATUS[status] } }).catch(() => {});
    }
    if (exception && typeof exception === 'object') {
      shipment.exception = { ...(shipment.exception || {}), reason: String(exception.reason || '').slice(0, 300), actionRequired: String(exception.actionRequired || '').slice(0, 500), isException: exception.isException !== false, resolved: Boolean(exception.resolved) };
    }

    const logText = String(newLog || '').trim().slice(0, 200) || (status ? status : '');
    if (logText) {
      shipment.history.forEach(log => { log.active = false; });
      shipment.history.unshift({ status: logText, time: istTime(), location: String(location || '').slice(0, 200) || 'Sai International', completed: true, active: true });
    }

    await shipment.save();
    res.json({ success: true, message: 'Shipment updated successfully', data: shipment });
  } catch (err) {
    console.error('Update shipment error:', err);
    res.status(500).json({ success: false, message: 'Server error updating shipment.' });
  }
};

exports.getDeliveryPartners = async (req, res) => {
  try {
    const partners = await User.find({ role: 'delivery_partner', isActive: { $ne: false } }).select('-password');
    res.json({ success: true, data: partners });
  } catch (err) {
    console.error('Fetch delivery partners error:', err);
    res.status(500).json({ success: false, message: 'Server error fetching partners.' });
  }
};

exports.assignDriver = async (req, res) => {
  try {
    const { driverId } = req.body;
    const driver = await User.findById(driverId);
    if (!driver || driver.role !== 'delivery_partner') {
      return res.status(400).json({ success: false, message: 'Please choose a valid driver.' });
    }
    const shipment = await Shipment.findByIdAndUpdate(req.params.id, { assignedTo: driver._id }, { new: true });
    if (!shipment) return res.status(404).json({ success: false, message: 'Shipment not found' });
    // Keep the matching pickup booking with the same driver
    if (shipment.awb) {
      await Booking.updateOne({ awb: shipment.awb }, { $set: { assignedTo: driver._id } })
        .catch(err => console.error('Sync booking driver error:', err.message));
    }
    res.json({ success: true, data: shipment });
  } catch (err) {
    console.error('Assign driver error:', err);
    res.status(500).json({ success: false, message: 'Server error assigning driver.' });
  }
};


// ---------- Email check (Admin > Settings) ----------
exports.getEmailStatus = async (req, res) => {
  const { checkConnection } = require('../services/emailService');
  res.json({ success: true, data: await checkConnection() });
};

// Sends only to the signed-in admin's own address, so it can't be used to email anyone else
exports.sendTestEmail = async (req, res) => {
  const { sendTestEmail } = require('../services/emailService');
  const { explain } = require('../services/mailer');
  try {
    const to = req.admin.email;
    await sendTestEmail(to);
    res.json({ success: true, message: `Test email sent to ${to}. Check the inbox and the spam folder.` });
  } catch (err) {
    res.status(502).json({ success: false, message: explain(err) });
  }
};
