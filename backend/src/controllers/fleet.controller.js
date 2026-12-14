const Vehicle = require('../models/Vehicle');

// Phase 12: Fleet & Maintenance Tracking
exports.getFleet = async (req, res) => {
  try {
    const fleet = await Vehicle.find().populate('driverId', 'name email phone').sort('-createdAt');
    
    // Auto-generate alerts if insurance is expiring within 30 days
    const today = new Date();
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(today.getDate() + 30);

    for (const vehicle of fleet) {
      if (vehicle.insuranceExpiry && vehicle.insuranceExpiry <= thirtyDaysFromNow) {
        const hasAlert = vehicle.maintenanceAlerts.some(a => !a.resolved && a.title.includes('Insurance'));
        if (!hasAlert) {
          vehicle.maintenanceAlerts.push({ title: 'Insurance Expiring Soon!' });
          await vehicle.save();
        }
      }
    }

    res.json({ success: true, count: fleet.length, data: fleet });
  } catch (err) {
    console.error('Fetch fleet error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Only these fields can be set from the admin screen
const vehicleFields = (b = {}) => {
  const out = {};
  if (b.registrationNumber !== undefined) out.registrationNumber = String(b.registrationNumber).trim().toUpperCase().slice(0, 20);
  if (['Van', 'Truck', 'Bike'].includes(b.vehicleType)) out.vehicleType = b.vehicleType;
  if (['Active', 'In Maintenance', 'Retired'].includes(b.status)) out.status = b.status;
  if (b.odometer !== undefined && Number.isFinite(Number(b.odometer)) && Number(b.odometer) >= 0) out.odometer = Number(b.odometer);
  if (b.insuranceExpiry !== undefined) out.insuranceExpiry = b.insuranceExpiry ? new Date(b.insuranceExpiry) : null;
  if (b.driverId !== undefined) out.driverId = b.driverId || null;
  return out;
};

exports.addVehicle = async (req, res) => {
  try {
    const data = vehicleFields(req.body);
    if (!data.registrationNumber) return res.status(400).json({ success: false, message: 'Enter the registration number.' });
    if (await Vehicle.findOne({ registrationNumber: data.registrationNumber })) return res.status(400).json({ success: false, message: 'This vehicle is already added.' });
    const newVehicle = await Vehicle.create(data);
    res.status(201).json({ success: true, message: 'Vehicle added to fleet', data: newVehicle });
  } catch (err) {
    console.error('Add vehicle error:', err);
    res.status(500).json({ success: false, message: 'Failed to add vehicle' });
  }
};

exports.addFuelLog = async (req, res) => {
  try {
    const { id } = req.params;
    const liters = Number(req.body.liters), cost = Number(req.body.cost);
    const receiptUrl = /^https:\/\//.test(String(req.body.receiptUrl || '')) ? String(req.body.receiptUrl).slice(0, 500) : undefined;
    if (!(liters > 0 && liters < 1000) || !(cost >= 0 && cost < 1000000)) return res.status(400).json({ success: false, message: 'Enter litres and cost.' });
    
    const vehicle = await Vehicle.findById(id);
    if (!vehicle) return res.status(404).json({ success: false, message: 'Vehicle not found' });

    vehicle.fuelLogs.push({ liters, cost, receiptUrl });
    await vehicle.save();

    res.json({ success: true, message: 'Fuel log recorded', data: vehicle });
  } catch (err) {
    console.error('Fuel log error:', err);
    res.status(500).json({ success: false, message: 'Failed to record fuel log' });
  }
};


exports.updateVehicle = async (req, res) => {
  try {
    const data = vehicleFields(req.body);
    if (data.registrationNumber) {
      const clash = await Vehicle.findOne({ registrationNumber: data.registrationNumber, _id: { $ne: req.params.id } });
      if (clash) return res.status(400).json({ success: false, message: 'Another vehicle has this registration number.' });
    }
    const vehicle = await Vehicle.findByIdAndUpdate(req.params.id, { $set: data }, { new: true, runValidators: true });
    if (!vehicle) return res.status(404).json({ success: false, message: 'Vehicle not found' });
    res.json({ success: true, message: 'Vehicle updated', data: vehicle });
  } catch (err) {
    console.error('Update vehicle error:', err);
    res.status(500).json({ success: false, message: 'Failed to update vehicle' });
  }
};

exports.deleteVehicle = async (req, res) => {
  try {
    const vehicle = await Vehicle.findByIdAndDelete(req.params.id);
    if (!vehicle) return res.status(404).json({ success: false, message: 'Vehicle not found' });
    res.json({ success: true, message: 'Vehicle removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to remove vehicle' });
  }
};

exports.addMaintenance = async (req, res) => {
  try {
    const title = String(req.body.title || '').trim().slice(0, 200);
    if (!title) return res.status(400).json({ success: false, message: 'Describe the maintenance job.' });
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ success: false, message: 'Vehicle not found' });
    vehicle.maintenanceAlerts.push({ title });
    await vehicle.save();
    res.json({ success: true, data: vehicle });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to save' });
  }
};

exports.resolveMaintenance = async (req, res) => {
  try {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ success: false, message: 'Vehicle not found' });
    const item = vehicle.maintenanceAlerts.id(req.params.mid);
    if (!item) return res.status(404).json({ success: false, message: 'Not found' });
    item.resolved = req.body.resolved !== false;
    await vehicle.save();
    res.json({ success: true, data: vehicle });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to save' });
  }
};
