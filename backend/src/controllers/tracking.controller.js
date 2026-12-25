const { cleanAwb } = require('../utils/awb');
const { istTime } = require('../utils/time');
const Shipment = require('../models/Shipment');
const EcomOrder = require('../models/EcomOrder');
const Booking = require('../models/Booking');
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { tripFor, pickupTripFor } = require('../services/liveTrip');

// Logged-in customer who made the booking for this AWB? (null when not logged in or not theirs)
async function bookingOwnerId(req, awb) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    const { id } = jwt.verify(h.slice(7), process.env.JWT_SECRET);
    const booking = await Booking.findOne({ awb }).select('user').lean();
    return booking && booking.user && String(booking.user) === String(id) ? String(id) : null;
  } catch (e) {
    return null;
  }
}

// What anyone with the AWB number may see. Never documents, proof-of-delivery files, finance,
// warehouse data, the driver, or the partner carrier (customers only ever see Sai).
const townOnly = (addr) => {
  const parts = String(addr || '').split(',').map(x => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts.slice(-1)[0] : parts[0] || '';
};

// The delivery partner card (Rapido-style), for the customer who booked only:
// first name, phone to call, and their vehicle number from Vehicles
async function partnerFor(driverId) {
  if (!driverId) return null;
  const rider = await User.findById(driverId).select('name phone').lean().catch(() => null);
  if (!rider) return null;
  const Vehicle = require('../models/Vehicle');
  const v = await Vehicle.findOne({ driverId, status: { $ne: 'Retired' } }).select('registrationNumber vehicleType').lean().catch(() => null);
  return {
    riderName: String(rider.name || '').trim().split(/\s+/)[0] || 'Partner',
    riderPhone: rider.phone || '',
    vehicle: v ? { number: v.registrationNumber, type: v.vehicleType } : null,
  };
}

// Visitors see a short name only ("Ravi K."), the person who booked sees the full name
const shortName = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
};

function publicShipment(s, isOwner) {
  const out = {
    _id: s._id, awb: s.awb, status: s.status, stage: s.stage, type: /india|\b[1-9]\d{5}\b/i.test(s.destination || '') ? 'domestic' : 'international',
    sender: isOwner ? s.sender : shortName(s.sender), receiver: isOwner ? s.receiver : shortName(s.receiver), contents: s.contents,
    carrier: 'Sai International',
    deadWeight: s.deadWeight, volWeight: s.volWeight, chargeableWeight: s.chargeableWeight,
    // Visitors see only the town/area, not the street address
    origin: isOwner ? s.origin : townOnly(s.origin), destination: isOwner ? s.destination : townOnly(s.destination), eta: s.eta,
    history: s.history || [],
    createdAt: s.createdAt, updatedAt: s.updatedAt,
  };
  if (s.exception && s.exception.isException) {
    out.exception = {
      isException: true, reason: s.exception.reason, actionRequired: s.exception.actionRequired, resolved: Boolean(s.exception.resolved),
    };
  }
  // Live trip (Zomato-style map) only while out for delivery; visitors get a rough delivery area only
  const trip = tripFor(s, isOwner);
  if (trip) out.liveTrip = trip;
  if (isOwner) {
    out.deliveryPreferences = s.deliveryPreferences || {};
    out.documents = (s.documents || []).map(d => ({ title: d.title, uploadedAt: d.uploadedAt }));
  }
  out.canManage = Boolean(isOwner);
  return out;
}



exports.getTracking = async (req, res) => {
  try {
    const awbCode = cleanAwb(req.params.awb);

    if (!awbCode || awbCode.length < 3) {
      return res.status(400).json({ success: false, message: 'Invalid AWB number.' });
    }

    let shipment = await Shipment.findOne({ awb: awbCode }).lean();

    if (shipment) {
      const isOwner = Boolean(await bookingOwnerId(req, awbCode));
      const data = publicShipment(shipment, isOwner);
      // The person who booked sees the delivery partner's first name (like food-delivery apps); never their phone
      if (isOwner && data.liveTrip && shipment.assignedTo) {
        Object.assign(data.liveTrip, await partnerFor(shipment.assignedTo));
      }
      // Before the parcel record exists the trip lives on the booking (pickup on the way)
      if (!data.liveTrip) {
        const bk = await Booking.findOne({ awb: awbCode }).select('status pickupTrip assignedTo').lean();
        const pt = pickupTripFor(bk, isOwner);
        if (pt) data.liveTrip = isOwner ? { ...pt, ...(await partnerFor(bk.assignedTo)) } : pt;
      }
      return res.json({ success: true, data, source: 'db' });
    }

    const ecomOrder = await EcomOrder.findOne({ orderNumber: awbCode }).lean();
    
    if (ecomOrder) {
      const type = ecomOrder.sendAbroad ? 'international' : 'domestic';
      let stage = 1;
      if (ecomOrder.status === 'confirmed') stage = 2;
      if (ecomOrder.status === 'shipped') stage = 3;
      if (ecomOrder.status === 'delivered') stage = 5;
      
      // Only real events with real times (no invented in-between times)
      const ecomLabels = { pending: 'Order Placed', confirmed: 'Packed & Ready for Dispatch', shipped: 'Dispatched', delivered: 'Delivered' };
      let syntheticHistory = [{ status: 'Order Placed', time: istTime(ecomOrder.createdAt), location: 'Sai International', completed: true, active: stage === 1 }];
      if (stage > 1) syntheticHistory.push({ status: ecomLabels[ecomOrder.status] || ecomOrder.status, time: istTime(ecomOrder.updatedAt || ecomOrder.createdAt), location: 'Sai International', completed: true, active: true });
      syntheticHistory = syntheticHistory.reverse();

      const ecomShipment = {
        awb: ecomOrder.orderNumber, status: ecomOrder.status.charAt(0).toUpperCase() + ecomOrder.status.slice(1),
        stage, type, sender: 'SAI E-Commerce Store', receiver: ecomOrder.receiver?.name || ecomOrder.customer.name,
        contents: ecomOrder.items.map(i => `${i.qty}x ${i.name}`).join(', '), carrier: 'Sai International',
        deadWeight: 'N/A', volWeight: 'N/A', chargeableWeight: 'N/A', origin: 'SAI Fulfillment Center', destination: ecomOrder.receiver?.country || 'India',
        eta: ecomOrder.status === 'delivered' ? 'Delivered' : 'Calculating...', history: syntheticHistory
      };
      return res.json({ success: true, data: ecomShipment, source: 'ecom' });
    }

    const booking = await Booking.findOne({ awb: awbCode }).lean();
    if (booking) {
      let progress = 0;
      if (booking.status === 'Confirmed') progress = 1;
      if (booking.status === 'Picked Up') progress = 2;
      if (booking.status === 'In Transit' || booking.status === 'Out for Delivery') progress = 3;
      if (booking.status === 'Delivered') progress = 4;

      let stage = 1;
      if (progress >= 2) stage = 2;
      if (progress >= 3) stage = 4;
      if (progress >= 4) stage = 5;

      // Only real events with real times; never the pickup street address
      let syntheticHistory = [{ status: 'Booking Created', time: istTime(booking.createdAt), location: booking.branchZone || 'Online', completed: true, active: progress === 0 }];
      const latest = { 1: 'Booking Confirmed', 2: 'Picked Up', 3: booking.status === 'Out for Delivery' ? 'Out for Delivery' : 'In Transit', 4: 'Delivered' }[progress];
      if (latest) syntheticHistory.push({ status: latest, time: istTime(booking.updatedAt || booking.createdAt), location: progress === 4 ? (booking.destCountry || '') : (booking.branchZone || 'Sai International'), completed: true, active: true });
      syntheticHistory = syntheticHistory.reverse();
      const isOwner = Boolean(await bookingOwnerId(req, awbCode));

      // Rapido-style: the partner is on the way to collect the parcel
      let pickupTrip = pickupTripFor(booking, isOwner);
      if (pickupTrip && isOwner) pickupTrip = { ...pickupTrip, ...(await partnerFor(booking.assignedTo)) };
      if (pickupTrip) syntheticHistory.unshift({ status: 'Pickup partner on the way', time: istTime(booking.pickupTrip.startedAt), location: booking.branchZone || 'Sai International', completed: true, active: true });

      const bookingShipment = {
        awb: booking.awb, status: booking.status, stage, type: /^india/i.test(booking.destCountry || '') ? 'domestic' : 'international',
        sender: isOwner ? booking.senderName : shortName(booking.senderName), receiver: isOwner ? booking.receiverName : shortName(booking.receiverName),
        contents: booking.itemCategory, carrier: 'Sai International', canManage: isOwner,
        ...(pickupTrip ? { liveTrip: pickupTrip, status: 'Pickup partner on the way' } : {}), serviceBrand: booking.serviceBrand || '', deadWeight: booking.estimatedWeight, volWeight: 'N/A', chargeableWeight: booking.estimatedWeight,
        origin: booking.branchZone || 'Kadapa Main', destination: booking.destCountry, eta: booking.status === 'Delivered' ? 'Delivered' : 'Pending Schedule', history: syntheticHistory
      };
      return res.json({ success: true, data: bookingShipment, source: 'booking' });
    }

    return res.status(404).json({ success: false, message: 'Shipment not found. Please check your tracking number and try again.' });
  } catch (err) {
    console.error('Tracking error:', err);
    return res.status(500).json({ success: false, message: 'Server error. Please try again.' });
  }
};

const NOT_OWNER = 'Please log in with the account that booked this parcel to make changes.';

exports.updatePreferences = async (req, res) => {
  try {
    const awbCode = cleanAwb(req.params.awb);
    if (!(await bookingOwnerId(req, awbCode))) return res.status(403).json({ success: false, message: NOT_OWNER });
    const { instruction, rescheduleDate, holdAtHub } = req.body;
    const shipment = await Shipment.findOne({ awb: awbCode });
    if (!shipment) return res.status(404).json({ success: false, message: 'This parcel has not been picked up yet, so delivery preferences can be changed after pickup.' });
    if (shipment.stage >= 5) return res.status(400).json({ success: false, message: 'This parcel is already delivered.' });

    if (!shipment.deliveryPreferences) shipment.deliveryPreferences = {};
    if (instruction !== undefined) shipment.deliveryPreferences.instruction = String(instruction).slice(0, 300);
    if (rescheduleDate !== undefined) shipment.deliveryPreferences.rescheduleDate = String(rescheduleDate).slice(0, 30);
    if (holdAtHub !== undefined) shipment.deliveryPreferences.holdAtHub = Boolean(holdAtHub);
    await shipment.save();
    res.json({ success: true, message: 'Delivery preferences updated successfully', data: { deliveryPreferences: shipment.deliveryPreferences } });
  } catch (err) {
    console.error('Update preferences error:', err);
    res.status(500).json({ success: false, message: 'Server error updating preferences.' });
  }
};

exports.uploadDocuments = async (req, res) => {
  try {
    const awbCode = cleanAwb(req.params.awb);
    if (!(await bookingOwnerId(req, awbCode))) return res.status(403).json({ success: false, message: NOT_OWNER });
    const title = String(req.body.title || '').trim().slice(0, 100);
    const url = String(req.body.url || '').trim().slice(0, 500);
    if (!title || !url) return res.status(400).json({ success: false, message: 'Document title and url are required.' });
    if (!/^https:\/\//i.test(url)) return res.status(400).json({ success: false, message: 'Please give a secure (https) link to the document.' });

    const shipment = await Shipment.findOne({ awb: awbCode });
    if (!shipment) return res.status(404).json({ success: false, message: 'Shipment not found' });

    shipment.documents.push({ title, url });
    if (shipment.exception && shipment.exception.isException) {
      shipment.exception.resolved = true;
      shipment.history.unshift({ status: 'Documents Uploaded by Consignee - Pending Review', time: istTime(), location: 'Online Portal', completed: true, active: true });
    }
    await shipment.save();
    res.json({ success: true, message: 'Document uploaded successfully' });
  } catch (err) {
    console.error('Upload document error:', err);
    res.status(500).json({ success: false, message: 'Server error uploading document.' });
  }
};
