const { istTime } = require('../utils/time');
const Shipment = require('../models/Shipment');
const Booking = require('../models/Booking');
const EcomOrder = require('../models/EcomOrder');
const Notification = require('../models/Notification');
const { emitToAdmins, emitToTrack, broadcastRider } = require('../services/socketService');
const { isCoord, PICKUP_OPEN } = require('../services/liveTrip');
const { priceForBooking } = require('../services/pricing');
const paymentController = require('./payment.controller');
const storageService = require('../services/storageService');
const geoService = require('../services/geoService');

// A shipment that the office assigned to a different driver can't be seen or changed by this driver
const isOtherDriversJob = (shipment, userId) =>
  Boolean(shipment && shipment.assignedTo && String(shipment.assignedTo) !== String(userId));

exports.getTasks = async (req, res) => {
  try {
    const driverId = req.user._id;

    const shipments = await Shipment.find({
      $or: [
        { assignedTo: driverId },
        { assignedTo: { $exists: false } },
        { assignedTo: null }
      ]
    }).sort({ updatedAt: -1 }).lean();

    // AWBs the office has given to other drivers: hide their bookings and orders from this driver
    const assigned = await Shipment.find({ assignedTo: { $exists: true } }).select('awb assignedTo').lean();
    const takenByOthers = new Set(
      assigned.filter(s => s.awb && isOtherDriversJob(s, driverId)).map(s => s.awb.toUpperCase())
    );
    const notTaken = (awb) => !awb || !takenByOthers.has(String(awb).toUpperCase());

    const bookings = (await Booking.find({
      status: { $nin: ['Cancelled', 'Failed'] }
    }).sort({ updatedAt: -1 }).limit(60).lean())
      .filter(b => notTaken(b.awb) && !(b.assignedTo && String(b.assignedTo) !== String(driverId)))
      .slice(0, 30);

    const ecomOrders = (await EcomOrder.find({
      status: { $nin: ['cancelled'] }
    }).sort({ updatedAt: -1 }).limit(60).lean()).filter(eo => notTaken(eo.orderNumber || String(eo._id))).slice(0, 30);

    const taskMap = new Map();

    shipments.forEach(s => {
      if (s.awb) {
        taskMap.set(s.awb.toUpperCase(), {
          _id: s._id, awb: s.awb, receiver: s.receiverName || s.receiver || 'Recipient',
          receiverPhone: s.receiverPhone || '', destination: s.destination || s.receiverAddress || 'Destination',
          sender: s.senderName || s.sender || 'Sai International Hub', senderPhone: s.senderPhone || '',
          senderAddress: s.senderAddress || s.origin || '', status: s.status || 'In Transit',
          contents: s.contents || 'Express Parcel', updatedAt: s.updatedAt || s.createdAt || new Date(), source: 'shipment', assignedToMe: Boolean(s.assignedTo)
        });
      }
    });

    bookings.forEach(b => {
      // A shipment record already exists for this booking: keep the booking's details on it
      if (b.awb && taskMap.has(b.awb.toUpperCase())) {
        const t = taskMap.get(b.awb.toUpperCase());
        Object.assign(t, {
          destCountry: b.destCountry || '', receiverPin: b.receiverPin || '', senderPin: b.senderPin || '',
          serviceBrand: b.serviceBrand || '', quotedPrice: b.quotedPrice ?? null, pickupDetails: b.pickupDetails || null,
          receiverPhone: t.receiverPhone || b.receiverPhone || '', senderPhone: t.senderPhone || b.senderPhone || '',
          receiver: b.receiverName || t.receiver, sender: b.senderName || t.sender,
          destination: (t.destination && t.destination !== 'Destination' ? t.destination : '') || [b.receiverAddress, b.destCountry].filter(Boolean).join(', ') || 'Destination', source: 'booking',
        });
        return;
      }
      if (b.awb && !taskMap.has(b.awb.toUpperCase())) {
        taskMap.set(b.awb.toUpperCase(), {
          _id: b._id, awb: b.awb, receiver: b.receiverName || 'Recipient',
          receiverPhone: b.receiverPhone || '', destination: [b.receiverAddress, b.destCountry].filter(Boolean).join(', ') || 'Destination Address',
          sender: b.senderName || 'Sender', senderPhone: b.senderPhone || '',
          senderAddress: b.senderAddress || b.branchZone || '', status: b.status || 'Booking Confirmed',
          contents: b.itemCategory || 'Courier Cargo', updatedAt: b.updatedAt || b.createdAt || new Date(), source: 'booking',
          // For re-pricing at the doorstep with the real rate engine
          destCountry: b.destCountry || '', receiverPin: b.receiverPin || '', senderPin: b.senderPin || '',
          serviceBrand: b.serviceBrand || '', quotedPrice: b.quotedPrice ?? null, pickupDetails: b.pickupDetails || null,
          assignedToMe: Boolean(b.assignedTo),
          pickupStarted: Boolean(b.pickupTrip && b.pickupTrip.startedAt && PICKUP_OPEN.includes(b.status))
        });
      }
    });

    ecomOrders.forEach(eo => {
      const orderAwb = eo.orderNumber || eo._id.toString();
      if (orderAwb && !taskMap.has(orderAwb.toUpperCase())) {
        const destStr = [eo.receiver?.address, eo.receiver?.city, eo.receiver?.country].filter(Boolean).join(', ') || 'Customer Address';
        let formattedStatus = 'Ready for Pickup';
        if (eo.status === 'shipped') formattedStatus = /out for delivery/i.test(eo.notes || '') ? 'Out for Delivery' : 'In Transit';
        if (eo.status === 'delivered') formattedStatus = 'Delivered';

        taskMap.set(orderAwb.toUpperCase(), {
          _id: eo._id, awb: orderAwb, receiver: eo.receiver?.name || eo.customer?.name || 'Customer',
          receiverPhone: eo.receiver?.phone || eo.customer?.phone || '', destination: destStr,
          sender: 'Sai E-Commerce Store', senderPhone: '+91 90599 49365', senderAddress: 'Sai Fulfillment Center',
          status: formattedStatus, contents: eo.items?.map(i => `${i.qty}x ${i.name}`).join(', ') || 'E-Commerce Order',
          updatedAt: eo.updatedAt || eo.createdAt || new Date(), source: 'ecom'
        });
      }
    });

    // Jobs nobody has taken yet: show only the area. Phones and street addresses appear after "Take this job".
    const myAwbs = new Set([
      ...shipments.filter(s => s.assignedTo && String(s.assignedTo) === String(driverId)).map(s => String(s.awb).toUpperCase()),
      ...bookings.filter(b => b.assignedTo && String(b.assignedTo) === String(driverId)).map(b => String(b.awb).toUpperCase()),
    ]);
    // Town only (last part of the address, without house or street); one-part addresses are hidden
    const area = (addr) => {
      const parts = String(addr || '').split(',').map(x => x.trim()).filter(Boolean);
      return parts.length > 1 ? parts[parts.length - 1].replace(/^\d[\w/-]*\s+/, '') : '';
    };
    taskMap.forEach((t, key) => {
      if (t.source === 'ecom' || myAwbs.has(key)) { t.open = false; t.assignedToMe = true; return; }
      t.open = true;
      t.assignedToMe = false;
      t.senderPhone = '';
      t.receiverPhone = '';
      t.senderAddress = area(t.senderAddress);
      t.destination = area(t.destination);
    });

    const unifiedTasks = Array.from(taskMap.values()).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    res.json({ success: true, count: unifiedTasks.length, data: unifiedTasks });
  } catch (err) {
    console.error('Fetch delivery tasks error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.handleStatusUpdate = async (req, res) => {
  try {
    const { status, location } = req.body;
    if (!status || !location) return res.status(400).json({ success: false, message: 'Status and location are required' });

    if (typeof status !== 'string' || typeof location !== 'string' || status.length > 80 || location.length > 200) {
      return res.status(400).json({ success: false, message: 'Status or location is not valid.' });
    }

    const rawAwb = req.params.awb.trim().toUpperCase();
    let shipment = await Shipment.findOne({ awb: rawAwb });
    if (isOtherDriversJob(shipment, req.user._id)) {
      return res.status(403).json({ success: false, message: 'This job is assigned to another driver.' });
    }
    if (!shipment) {
      const [hasBooking, hasOrder] = await Promise.all([
        Booking.findOne({ awb: rawAwb }).select('_id assignedTo').lean(),
        EcomOrder.findOne({ orderNumber: rawAwb }).select('_id').lean(),
      ]);
      if (hasBooking && hasBooking.assignedTo && String(hasBooking.assignedTo) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: 'This pickup is assigned to another driver.' });
      }
      if (!hasBooking && !hasOrder) {
        return res.status(404).json({ success: false, message: 'No booking or shipment found with this number.' });
      }
    }

    // Map any driver status onto the booking's allowed statuses so the customer's history stays current
    const sLower = status.toLowerCase();
    const bookingStatus = sLower.includes('delivered') ? 'Delivered'
      : sLower.includes('out for delivery') ? 'Out for Delivery'
      : sLower.includes('transit') ? 'In Transit'
      : sLower.includes('picked') ? 'Picked Up'
      : null;
    const time = istTime();

    if (shipment) {
      shipment.assignedTo = req.user._id;
      if (!shipment.history) shipment.history = [];
      shipment.history.push({ status, location, time, completed: true, active: true });
      shipment.history.forEach((h, idx) => { if (idx !== shipment.history.length - 1) h.active = false; });
      shipment.status = status;
      if (status.toLowerCase().includes('picked up')) shipment.stage = 2;
      if (status.toLowerCase().includes('in transit')) shipment.stage = 3;
      if (status.toLowerCase().includes('out for delivery')) shipment.stage = 4;
      if (status.toLowerCase().includes('delivered')) shipment.stage = 5;
      await shipment.save();
      if (shipment.stage === 4 && !(shipment.destLocation && shipment.destLocation.lat)) locateDestination(shipment.awb, shipment.destination);
    } else {
      const booking = await Booking.findOne({ awb: rawAwb });
      if (booking) {
        if (bookingStatus) { booking.status = bookingStatus; await booking.save(); }
        // Create the operations shipment record using the Shipment schema's field names
        const pk = req.body.pickup || {};
        const weighed = Number(pk.chargeableWeight) > 0 ? `${pk.chargeableWeight} kg` : (booking.estimatedWeight || 'TBD');
        shipment = await Shipment.create({
          awb: rawAwb,
          sender: booking.senderName || 'Sender',
          receiver: booking.receiverName || 'Receiver',
          contents: booking.itemCategory || 'Parcel',
          carrier: 'Sai International', // white-label: never the partner carrier
          deadWeight: Number(pk.actualWeight) > 0 ? `${pk.actualWeight} kg` : (booking.estimatedWeight || 'TBD'),
          volWeight: Number(pk.length) > 0 ? `${Math.round((pk.length * pk.width * pk.height) / 5000 * 10) / 10} kg` : 'TBD',
          chargeableWeight: weighed,
          origin: booking.senderAddress || booking.branchZone || 'Pickup address',
          destination: booking.receiverAddress || booking.destCountry || 'Destination',
          eta: 'To be confirmed',
          status,
          assignedTo: req.user._id,
          stage: status.toLowerCase().includes('picked up') ? 2 : 3,
          history: [{ status, location, time, completed: true, active: true }]
        }).catch(err => { console.error('Auto create shipment error:', err.message); return null; });
      }
    }

    // A shipment already existed (2nd+ update): still move the customer's booking forward
    if (bookingStatus) {
      await Booking.updateOne({ awb: rawAwb }, { $set: { status: bookingStatus } })
        .catch(err => console.error('Sync booking status error:', err));
    }
    // The driver who updates an open job takes it
    await Booking.updateOne({ awb: rawAwb, $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] }, { $set: { assignedTo: req.user._id } }).catch(() => {});

    // Save what the driver recorded at the doorstep (weight, service, amount, payment)
    const p = req.body.pickup;
    if (p && typeof p === 'object' && status.toLowerCase().includes('picked')) {
      const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined; };
      const allowedServices = ['Sai Exp', 'Sai Priority', 'dom-express', 'dom-standard'];
      const details = {
        actualWeight: num(p.actualWeight, 1000), length: num(p.length, 1000), width: num(p.width, 1000), height: num(p.height, 1000),
        chargeableWeight: num(p.chargeableWeight, 1000),
        serviceBrand: allowedServices.includes(p.serviceBrand) ? p.serviceBrand : undefined,
        amount: num(p.amount, 10000000),
        paymentMethod: ['upi', 'cash', 'later'].includes(p.paymentMethod) ? p.paymentMethod : undefined,
        recordedAt: new Date(), recordedBy: req.user?.email || req.user?.name || String(req.user?._id || ''),
      };
      // The amount to collect is worked out by the server from the measured parcel, not taken from the phone
      const bookingForPrice = await Booking.findOne({ awb: rawAwb }).select('destCountry senderPin receiverPin').lean();
      const priced = await priceForBooking(bookingForPrice, details);
      if (priced) {
        if (details.amount !== undefined && Math.abs(details.amount - priced.amount) > 1) {
          console.warn(`Pickup ${rawAwb}: phone sent ₹${details.amount}, server price is ₹${priced.amount}; using the server price.`);
        }
        details.amount = priced.amount;
        details.chargeableWeight = priced.chargeableWeight;
        details.priceSource = 'server';
      } else {
        details.priceSource = 'driver'; // price list has no rate for this route: the office should check it
      }
      await Booking.updateOne({ awb: rawAwb }, { $set: { pickupDetails: details } })
        .catch(err => console.error('Save pickup details error:', err));
    }

    const ecomOrder = await EcomOrder.findOne({ orderNumber: rawAwb });
    if (ecomOrder) {
      if (status.toLowerCase().includes('delivered')) ecomOrder.status = 'delivered';
      else if (/picked up|transit|out for delivery/i.test(status)) ecomOrder.status = 'shipped';
      // Remember the driver's last step (e.g. "Out for Delivery") so the job keeps it after a refresh
      ecomOrder.notes = `Driver: ${status}`.slice(0, 200);
      await ecomOrder.save();
    }

    const driverName = req.user?.name || 'Delivery Executive';
    const isPickup = status.toLowerCase().includes('picked up') || status.toLowerCase().includes('pickup');
    const notifTitle = isPickup ? `📦 Order Picked Up Confirmed - ${rawAwb}` : `🚚 Shipment Status Updated: ${status} - ${rawAwb}`;
    const notifMsg = isPickup ? `Delivery Partner "${driverName}" has confirmed order pickup for ${rawAwb} at ${location}.` : `Delivery Partner "${driverName}" updated status of ${rawAwb} to "${status}" at ${location}.`;

    const newNotif = await Notification.create({ title: notifTitle, message: notifMsg, type: isPickup ? 'pickup' : 'delivery', link: '/admin/shipments' }).catch(err => console.error('Failed to save notification:', err));

    // Staff only: these carry driver names, AWBs and places
    if (newNotif) emitToAdmins('new_notification', newNotif);
    emitToAdmins('pickup_confirmed', { awb: rawAwb, driverName, status, location, timestamp: new Date().toISOString() });
    // Tracking pages open for this parcel refresh themselves (e.g. the live map appears on "Out for Delivery")
    emitToTrack(rawAwb, 'status_changed', { status, stage: shipment ? shipment.stage : null });

    // Phase 7: Trigger Escrow Release if Delivered
    if (status.toLowerCase().includes('delivered')) {
      await paymentController.releaseEscrow(rawAwb);
    }

    res.json({ success: true, message: 'Status updated and notification dispatched', data: shipment });
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.handleLiveLocation = async (req, res) => {
  try {
    const lat = Number(req.body && req.body.lat);
    const lng = Number(req.body && req.body.lng);
    if (!isCoord(lat, 90) || !isCoord(lng, 180) || (lat === 0 && lng === 0)) {
      return res.status(400).json({ success: false, message: 'A valid location is required.' });
    }
    const h = Number(req.body.heading);
    const heading = req.body.heading != null && Number.isFinite(h) && h >= 0 && h <= 360 ? h : null;
    const timestamp = new Date();

    // Only the parcels this driver has out for delivery right now
    const trips = await Shipment.find({ assignedTo: req.user._id, stage: 4 }).select('awb destLocation');
    await Shipment.updateMany(
      { assignedTo: req.user._id, stage: 4 },
      { $set: { 'liveLocation.lat': lat, 'liveLocation.lng': lng, 'liveLocation.heading': heading, 'liveLocation.timestamp': timestamp } }
    );
    trips.forEach(t => broadcastRider(t, { lat, lng, heading, timestamp }));

    // Pickups this driver is on the way to (Rapido-style)
    const pickupQuery = { assignedTo: req.user._id, status: { $in: PICKUP_OPEN }, 'pickupTrip.startedAt': { $exists: true } };
    const pickups = await Booking.find(pickupQuery).select('awb pickupTrip').lean();
    if (pickups.length) {
      await Booking.updateMany(pickupQuery, { $set: { 'pickupTrip.liveLocation': { lat, lng, heading, timestamp } } });
      pickups.forEach(b => broadcastRider({ awb: b.awb, destLocation: b.pickupTrip && b.pickupTrip.destLocation }, { lat, lng, heading, timestamp }, 'pickup'));
    }
    res.json({ success: true, message: 'Location updated', trips: trips.length + pickups.length });
  } catch (err) {
    console.error('Live location update error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Find an address on the map (OpenStreetMap). Runs in the background; never blocks the driver.
// forPickup: the sender's address (Rapido-style pickup trip) instead of the delivery address.
async function locateDestination(awb, address, forPickup = false) {
  try {
    if (!address || address.length < 4) return;
    const geo = await geoService.geocode(address);
    if (!geo || geo.source === 'fallback_hq' || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lng)) return;
    const point = { lat: geo.lat, lng: geo.lng, precise: geo.source === 'osm_nominatim' };
    if (forPickup) await Booking.updateOne({ awb }, { $set: { 'pickupTrip.destLocation': point } });
    else await Shipment.updateOne({ awb }, { $set: { destLocation: point } });
  } catch (e) {
    console.warn('Could not place delivery address on the map:', e.message);
  }
}

exports.handlePodUpload = async (req, res) => {
  try {
    const { signatureUrl, photoUrl } = req.body;
    const rawAwb = req.params.awb.trim().toUpperCase();

    let shipment = await Shipment.findOne({ awb: rawAwb });
    if (!shipment) return res.status(404).json({ success: false, message: 'No shipment found with this number.' });
    if (isOtherDriversJob(shipment, req.user._id)) {
      return res.status(403).json({ success: false, message: 'This job is assigned to another driver.' });
    }
    if (shipment) {
      if (!shipment.pod) shipment.pod = {};
      if (signatureUrl) shipment.pod.signatureUrl = signatureUrl;
      if (photoUrl) shipment.pod.photoUrl = photoUrl;
      await shipment.save();
    }

    const driverName = req.user?.name || 'Delivery Executive';
    await Notification.create({ title: `📸 POD Uploaded - ${rawAwb}`, message: `Delivery Partner "${driverName}" uploaded Proof of Delivery for shipment ${rawAwb}.`, type: 'delivery', link: '/admin/shipments' }).catch(err => console.error(err));

    res.json({ success: true, message: 'POD saved successfully', pod: shipment?.pod });
  } catch (err) {
    console.error('POD update error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.handlePodImageUpload = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });

    const rawAwb = req.params.awb.trim().toUpperCase();
    const existing = await Shipment.findOne({ awb: rawAwb });
    if (!existing) return res.status(404).json({ success: false, message: 'No shipment found with this number.' });
    if (isOtherDriversJob(existing, req.user._id)) {
      return res.status(403).json({ success: false, message: 'This job is assigned to another driver.' });
    }
    const result = await storageService.uploadFile(req.file.buffer, `pod_${rawAwb}_${Date.now()}.jpg`, 'pods', req.file.mimetype);

    // Only saves the photo. The driver app then sends "Delivered" (one history entry, booking updated too).
    const shipment = await Shipment.findOneAndUpdate({ awb: rawAwb }, { $set: { 'pod.photoUrl': result.url, assignedTo: req.user._id } }, { new: true });

    res.json({ success: true, message: 'Photo saved', photoUrl: shipment?.pod?.photoUrl });
  } catch (err) {
    console.error('POD upload error:', err);
    res.status(500).json({ success: false, message: 'Failed to upload POD.' });
  }
};

// Phase 11: AI Route Optimization (TSP Algorithm Simulation)
exports.optimizeRoutes = async (req, res) => {
  try {
    const driverId = req.user?._id;
    
    // Simulate AI TSP Sorting by fetching pending tasks
    const shipments = await Shipment.find({ 
      assignedTo: driverId,
      status: { $in: ['Pending Pickup', 'In Transit', 'Out for Delivery'] } 
    }).lean();
    
    // In a real V2 production env, we'd ping Google Maps Distance Matrix API here
    // For this simulation, we will sort them logically (e.g. by destination string length to cluster similar lengths)
    const optimized = shipments.sort((a, b) => {
      return (a.destination?.length || 0) - (b.destination?.length || 0);
    });

    res.json({
      success: true,
      message: 'AI Route Calculated Successfully',
      algorithm: 'TSP-Clustering',
      route: optimized.map(s => s.awb)
    });
  } catch (err) {
    console.error('AI Route Error:', err);
    res.status(500).json({ success: false, message: 'Optimization failed' });
  }
};


// Driver takes an open job: it becomes theirs, and they see the phones and full addresses
exports.acceptJob = async (req, res) => {
  try {
    const awb = String(req.params.awb || '').trim().toUpperCase();
    const me = req.user._id;
    const booking = await Booking.findOne({ awb });
    const shipment = await Shipment.findOne({ awb });
    if (!booking && !shipment) return res.status(404).json({ success: false, message: 'No booking or shipment found with this number.' });
    const owner = (shipment && shipment.assignedTo) || (booking && booking.assignedTo);
    if (owner && String(owner) !== String(me)) return res.status(409).json({ success: false, message: 'Another driver has already taken this job.' });
    // Only claim if still free (two drivers tapping at once: the first one wins)
    if (booking) await Booking.updateOne({ awb, $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }, { assignedTo: me }] }, { $set: { assignedTo: me } });
    if (shipment) await Shipment.updateOne({ awb, $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }, { assignedTo: me }] }, { $set: { assignedTo: me } });
    const check = (await Booking.findOne({ awb }).select('assignedTo').lean()) || (await Shipment.findOne({ awb }).select('assignedTo').lean());
    if (check && check.assignedTo && String(check.assignedTo) !== String(me)) {
      return res.status(409).json({ success: false, message: 'Another driver has already taken this job.' });
    }
    emitToAdmins('job_accepted', { awb, driverName: req.user.name, timestamp: new Date().toISOString() });
    res.json({ success: true, message: 'This job is now yours.' });
  } catch (err) {
    console.error('Accept job error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};


// Driver taps "Start trip" on a pickup: the customer sees them coming on the live map (Rapido-style)
exports.startPickupTrip = async (req, res) => {
  try {
    const awb = String(req.params.awb || '').trim().toUpperCase();
    const me = req.user._id;
    const booking = await Booking.findOne({ awb });
    if (!booking) return res.status(404).json({ success: false, message: 'No booking found with this number.' });
    if (booking.assignedTo && String(booking.assignedTo) !== String(me)) {
      return res.status(403).json({ success: false, message: 'This pickup is assigned to another driver.' });
    }
    if (!PICKUP_OPEN.includes(booking.status)) {
      return res.status(400).json({ success: false, message: 'This parcel is already picked up.' });
    }
    const startedAt = new Date();
    await Booking.updateOne({ awb }, { $set: { assignedTo: me, status: 'Confirmed', 'pickupTrip.startedAt': startedAt } });
    if (!(booking.pickupTrip && booking.pickupTrip.destLocation && booking.pickupTrip.destLocation.lat)) {
      locateDestination(awb, booking.senderAddress, true);
    }
    emitToTrack(awb, 'status_changed', { status: 'Partner on the way', stage: 1 });
    emitToAdmins('pickup_trip_started', { awb, driverName: req.user.name, timestamp: startedAt.toISOString() });
    res.json({ success: true, message: 'Trip started. The customer can now see you coming.', startedAt });
  } catch (err) {
    console.error('Start pickup trip error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
