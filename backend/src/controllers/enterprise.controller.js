const { istTime } = require('../utils/time');
const Shipment = require('../models/Shipment');
const Notification = require('../models/Notification');

// Enterprise AWB Generation Engine (Phase 6)
const { newAwb } = require('../utils/awb');

// Enterprise (business) shipment: real AWB, real numbers only. Nothing is made up:
// partner AWB, e-way bill and rack position are saved only when staff type them.
exports.generateEnterpriseAWB = async (req, res) => {
  try {
    const b = req.body || {};
    const str = (v, max = 200) => String(v || '').trim().slice(0, max);
    const num = (v, max) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 && n <= max ? n : 0; };
    const weight = num(b.weight, 5000);
    const l = num(b.length, 500), w = num(b.width, 500), h = num(b.height, 500);
    if (!str(b.senderName) || !str(b.receiverName) || !str(b.destination) || !weight) {
      return res.status(400).json({ success: false, message: 'Please fill in sender, receiver, destination and weight.' });
    }
    const volWeight = (l * w * h) / 5000;
    const chargeable = Math.ceil(Math.max(volWeight, weight) * 2) / 2;
    const provider = ['SaiNetwork', 'FedEx', 'DHL', 'BlueDart'].includes(b.provider) ? b.provider : 'SaiNetwork';
    const awb = await newAwb();
    const origin = str(b.originHub) || 'Kadapa Head Office';

    const newShipment = await Shipment.create({
      awb, status: 'Booked', stage: 1,
      sender: str(b.senderName), receiver: str(b.receiverName), contents: str(b.items) || 'General Goods',
      carrier: 'Sai International', // customers only ever see Sai
      deadWeight: `${weight} kg`, volWeight: `${volWeight.toFixed(2)} kg`, chargeableWeight: `${chargeable} kg`,
      origin, destination: str(b.destination), eta: 'To be confirmed',
      // Staff-only details (never sent to the public tracking page)
      thirdPartyLogistics: { provider, externalAwb: str(b.externalAwb, 60) || undefined },
      wms: { aisle: str(b.aisle, 20) || undefined, bin: str(b.bin, 20) || undefined },
      finance: { ewayBillNumber: str(b.ewayBillNumber, 30) || undefined, insuranceValue: num(b.insuranceValue, 100000000) || 0, corporateWalletId: str(b.corporateWalletId, 60) || undefined },
      franchiseHub: origin,
      history: [{ status: 'Booked', time: istTime(), location: origin, completed: true, active: true }],
    });

    await Notification.create({ type: 'order', title: `Enterprise AWB ${awb}`, message: `${str(b.senderName)} → ${str(b.destination)}, ${chargeable} kg`, link: '/admin/shipments' }).catch(() => {});
    res.status(201).json({ success: true, message: 'Enterprise AWB created', data: newShipment });
  } catch (err) {
    console.error('Enterprise AWB Error:', err);
    res.status(500).json({ success: false, message: 'Could not create the enterprise AWB. Please try again.' });
  }
};
