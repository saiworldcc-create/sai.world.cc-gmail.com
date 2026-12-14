// One fixed list of parcel statuses, each with its stage (1-5), so counts and the tracking page agree.
const STATUS_STAGE = {
  'Booked': 1,
  'Picked Up': 2,
  'Received at Branch': 2,
  'In Transit': 3,
  'Customs Clearance': 3,
  'Out for Delivery': 4,
  'Delivered': 5,
  'Exception': null, // keeps the current stage
  'Cancelled': null,
};
// Booking statuses that follow the parcel
const BOOKING_STATUS = { 'Picked Up': 'Picked Up', 'Received at Branch': 'Picked Up', 'In Transit': 'In Transit', 'Customs Clearance': 'In Transit', 'Out for Delivery': 'Out for Delivery', 'Delivered': 'Delivered', 'Cancelled': 'Cancelled' };

// Map free text (old data, driver app) to the fixed list
function normaliseStatus(text) {
  const t = String(text || '').toLowerCase();
  if (t.includes('cancel')) return 'Cancelled';
  if (t.includes('exception') || t.includes('held') || t.includes('failed')) return 'Exception';
  if (t.includes('out for delivery')) return 'Out for Delivery';
  if (t.includes('deliver')) return 'Delivered';
  if (t.includes('custom')) return 'Customs Clearance';
  if (t.includes('transit') || t.includes('depart') || t.includes('dispatch')) return 'In Transit';
  if (t.includes('received') || t.includes('branch')) return 'Received at Branch';
  if (t.includes('picked')) return 'Picked Up';
  return 'Booked';
}

module.exports = { STATUS_STAGE, BOOKING_STATUS, normaliseStatus };
