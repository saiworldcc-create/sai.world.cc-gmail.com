const Shipment = require('../models/Shipment');
const LedgerTransaction = require('../models/LedgerTransaction');

// Phase 9: Complex Aggregation Pipeline for Revenue over the last 30 days
exports.getRevenueAnalytics = async (req, res) => {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const revenueData = await LedgerTransaction.aggregate([
      {
        $match: {
          type: 'Credit',
          status: 'Completed',
          createdAt: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
          },
          revenue: { $sum: '$amount' }
        }
      },
      { $sort: { '_id': 1 } }
    ]);

    // Courier money: paid online, or cash / UPI collected at pickup or at the counter
    const Booking = require('../models/Booking');
    const courierData = await Booking.aggregate([
      { $match: { createdAt: { $gte: thirtyDaysAgo }, status: { $ne: 'Cancelled' } } },
      { $project: {
          day: { $dateToString: { format: '%Y-%m-%d', date: { $ifNull: ['$pickupDetails.recordedAt', '$createdAt'] }, timezone: 'Asia/Kolkata' } },
          amount: { $cond: [
            { $gt: [{ $ifNull: ['$paymentAmount', 0] }, 0] }, '$paymentAmount',
            { $cond: [{ $in: ['$pickupDetails.paymentMethod', ['cash', 'upi']] }, { $ifNull: ['$pickupDetails.amount', 0] }, 0] },
          ] },
      } },
      { $match: { amount: { $gt: 0 } } },
      { $group: { _id: '$day', courier: { $sum: '$amount' } } },
    ]);

    const byDay = {};
    revenueData.forEach(r => { byDay[r._id] = { date: r._id, shop: r.revenue, courier: 0 }; });
    courierData.forEach(c => { byDay[c._id] = { ...(byDay[c._id] || { date: c._id, shop: 0 }), courier: c.courier }; });
    const formattedData = Object.values(byDay)
      .map(d => ({ ...d, revenue: Math.round((d.shop || 0) + (d.courier || 0)) }))
      .sort((a, b) => a.date.localeCompare(b.date));

    res.json({ success: true, data: formattedData });
  } catch (err) {
    console.error('Revenue analytics error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Phase 9: Shipment Volume by Status
exports.getShipmentAnalytics = async (req, res) => {
  try {
    const volumeData = await Shipment.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    const formattedData = volumeData.map(item => ({
      name: item._id || 'Pending',
      value: item.count
    }));


    res.json({ success: true, data: formattedData });
  } catch (err) {
    console.error('Shipment analytics error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
