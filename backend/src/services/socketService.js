const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const { cacheLiveLocation } = require('./redisService');
const { estimate } = require('./liveTrip');

let io;

const AWB_RE = /^[A-Z0-9-]{4,40}$/i;
const cleanAwb = (v) => (typeof v === 'string' && AWB_RE.test(v.trim()) ? v.trim().toUpperCase() : null);
const isCoord = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;

// Who is on this connection? Reads the login token the app sends in `auth.token`.
// No token (or a bad one) = a public visitor, who may only follow a parcel's tracking.
async function identify(socket, next) {
  socket.data.admin = null;
  socket.data.user = null;
  const token = socket.handshake.auth && socket.handshake.auth.token;
  if (!token || typeof token !== 'string') return next();
  try {
    const { id } = jwt.verify(token, process.env.JWT_SECRET);
    const Admin = require('../models/Admin');
    const admin = await Admin.findById(id).select('_id role isActive');
    if (admin && admin.isActive) {
      socket.data.admin = admin;
      return next();
    }
    const User = require('../models/User');
    const user = await User.findById(id).select('_id role');
    if (user) socket.data.user = user;
  } catch (e) {
    // invalid or expired token: treat as a public visitor
  }
  return next();
}

const isDriver = (socket) => socket.data.user && socket.data.user.role === 'delivery_partner';

const initSocket = (server) => {
  io = socketIo(server, {
    cors: { origin: true, methods: ['GET', 'POST'] },
  });

  io.use(identify);

  io.on('connection', (socket) => {
    // Admin alerts and the fleet map: staff logins only
    socket.on('admin_join', () => {
      if (!socket.data.admin) return socket.emit('join_refused', { room: 'admin', message: 'Please log in to the admin panel.' });
      socket.join('admin_global');
    });

    // Vendor updates: only the vendor's own room
    socket.on('vendor_join', (vendorId) => {
      const u = socket.data.user;
      if (!u || String(u._id) !== String(vendorId)) return socket.emit('join_refused', { room: 'vendor' });
      socket.join(`vendor_${u._id}`);
    });

    // Public tracking page: anyone with the AWB number can follow that parcel (same as the tracking page)
    socket.on('customer_join_awb', (awb) => {
      const a = cleanAwb(awb);
      if (a) socket.join(`track_${a}`);
    });

    socket.on('driver_join_awb', (awb) => {
      const a = cleanAwb(awb);
      if (a && isDriver(socket)) socket.join(`track_${a}`);
    });

    // Live position from a driver: only for a parcel that is assigned to that driver
    socket.on('driver_update_location', async (data) => {
      try {
        if (!isDriver(socket) || !data) return;
        const awb = cleanAwb(data.awb);
        const { lat, lng } = data;
        if (!awb || !isCoord(lat, 90) || !isCoord(lng, 180)) return;

        const Shipment = require('../models/Shipment');
        const shipment = await Shipment.findOne({ awb }).select('awb assignedTo stage destLocation');
        if (!shipment || String(shipment.assignedTo) !== String(socket.data.user._id) || shipment.stage !== 4) return;

        const heading = isCoord(data.heading, 360) ? data.heading : null;
        const at = new Date();
        await Shipment.updateOne({ awb }, { $set: { liveLocation: { lat, lng, heading, timestamp: at } } });
        broadcastRider(shipment, { lat, lng, heading, timestamp: at });
        await cacheLiveLocation(awb, lat, lng);
      } catch (e) {
        console.error('Live location (socket) error:', e.message);
      }
    });
  });
};

const getIo = () => {
  if (!io) {
    throw new Error('Socket.io not initialized!');
  }
  return io;
};

// Send something to logged-in staff only (never to public visitors)
const emitToAdmins = (event, payload) => {
  try {
    if (io) io.to('admin_global').emit(event, payload);
  } catch (e) {
    console.error('Socket emit error:', e.message);
  }
};

// Send something to everyone following one parcel on the tracking page
const emitToTrack = (awb, event, payload) => {
  try {
    if (io && awb) io.to(`track_${String(awb).toUpperCase()}`).emit(event, payload);
  } catch (e) {
    console.error('Socket emit error:', e.message);
  }
};

// A rider moved: tell the parcel's tracking page (with a fresh arrival estimate) and the staff fleet map.
// Only the rider's position and the estimate are sent; never the address.
const broadcastRider = (shipment, point, phase = 'delivery') => {
  const timestamp = new Date(point.timestamp || Date.now()).toISOString();
  const rider = { lat: point.lat, lng: point.lng, heading: point.heading ?? null, timestamp };
  emitToTrack(shipment.awb, 'live_location_update', { ...rider, phase, eta: estimate(rider, shipment.destLocation) });
  emitToAdmins('admin_fleet_update', { awb: shipment.awb, ...rider });
};

module.exports = { initSocket, getIo, emitToAdmins, emitToTrack, broadcastRider };
