const mongoose = require('mongoose');

const trackingHistorySchema = new mongoose.Schema({
  status: { type: String, required: true },
  time: { type: String, required: true },
  location: { type: String, required: true },
  completed: { type: Boolean, default: true },
  active: { type: Boolean, default: false },
});

const shipmentSchema = new mongoose.Schema(
  {
    awb: { type: String, required: true, unique: true, uppercase: true, trim: true },
    status: { type: String, required: true, default: 'In Transit' },
    stage: { type: Number, required: true, default: 1, min: 1, max: 5 },
    sender: { type: String, required: true },
    receiver: { type: String, required: true },
    contents: { type: String, required: true },
    carrier: { type: String, required: true },
    deadWeight: { type: String, required: true },
    volWeight: { type: String, required: true },
    chargeableWeight: { type: String, required: true },
    origin: { type: String, required: true },
    destination: { type: String, required: true },
    eta: { type: String, required: true },
    history: [trackingHistorySchema],
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    
    // Enterprise Logistics & WMS
    thirdPartyLogistics: {
      provider: { type: String, enum: ['SaiNetwork', 'FedEx', 'DHL', 'BlueDart'], default: 'SaiNetwork' },
      externalAwb: { type: String }
    },
    wms: {
      aisle: { type: String },
      bin: { type: String }
    },
    finance: {
      ewayBillNumber: { type: String },
      insuranceValue: { type: Number, default: 0 },
      corporateWalletId: { type: String }
    },
    franchiseHub: { type: String },
    liveLocation: {
      lat: { type: Number },
      lng: { type: Number },
      heading: { type: Number },
      timestamp: { type: Date }
    },
    // Where the parcel is going on the map (found from the delivery address when it goes out for delivery)
    destLocation: {
      lat: { type: Number },
      lng: { type: Number },
      precise: { type: Boolean, default: false }
    },
    pod: {
      signatureUrl: { type: String },
      photoUrl: { type: String }
    },
    exception: {
      isException: { type: Boolean, default: false },
      reason: { type: String },
      actionRequired: { type: String },
      resolved: { type: Boolean, default: false }
    },
    documents: [{
      title: { type: String, required: true },
      url: { type: String, required: true },
      uploadedAt: { type: Date, default: Date.now }
    }],
    deliveryPreferences: {
      instruction: { type: String },
      rescheduleDate: { type: String },
      holdAtHub: { type: Boolean, default: false }
    },
  },
  { timestamps: true }
);

shipmentSchema.index({ createdAt: -1 });
shipmentSchema.index({ status: 1 });

module.exports = mongoose.model('Shipment', shipmentSchema);
