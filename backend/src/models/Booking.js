const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    // Generated AWB
    awb: { type: String, required: true, unique: true },

    // User Reference
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    // Sender Info (Step 1)
    senderName: { type: String, required: true, trim: true },
    senderPhone: { type: String, required: true, trim: true },
    senderAddress: { type: String, required: true, trim: true },
    branchZone: { type: String, default: 'Kadapa Main' },
    pickupDate: { type: String },
    pickupTimeSlot: { type: String, default: 'Morning (09:00 AM – 12:00 PM)' },
    location: {
      lat: { type: Number },
      lng: { type: Number }
    },

    // Shipment Info (Step 2)
    destCountry: { type: String, required: true },
    receiverName: { type: String, required: true, trim: true },
    receiverPhone: { type: String, required: true, trim: true },
    // Full delivery address (street, city, postcode) where the receiver gets the parcel
    receiverAddress: { type: String, trim: true, maxlength: 500, default: '' },
    itemCategory: { type: String, default: 'NRI Food & Pickles' },
    estimatedWeight: { type: String, default: '5–10 kg' },
    specialInstructions: { type: String, default: '' },
    // 'online' = booked by the customer; 'counter' = parcel brought to a Sai branch and booked by staff
    source: { type: String, enum: ['online', 'counter'], default: 'online' },
    senderEmail: { type: String, trim: true, maxlength: 200 },
    // What the customer told us when booking (the driver measures the real weight at pickup)
    packaging: { type: String, enum: ['vacuum', 'standard'], default: 'standard' },
    paymentPreference: { type: String, enum: ['at_pickup', 'online'], default: 'at_pickup' },
    declaredWeight: { type: Number, min: 0, max: 1000 },
    declaredDims: { length: { type: Number, min: 0 }, width: { type: Number, min: 0 }, height: { type: Number, min: 0 } },
    receiverEmail: { type: String, trim: true, maxlength: 200 },
    // Customs: declared value (INR) and type of goods
    customsValue: { type: Number, min: 0 },
    shipmentType: { type: String, trim: true, maxlength: 120 },
    // Staff-only files (KYC, parcel photos): never shown on public tracking
    staffFiles: [{ name: String, url: String, kind: { type: String, enum: ['kyc', 'photo'] }, uploadedAt: { type: Date, default: Date.now } }],

    // Service chosen by the customer from the live quote (Sai brand, never the carrier)
    serviceBrand: { type: String, enum: ['Sai Exp', 'Sai Priority', 'Sai Self', 'dom-express', 'dom-standard', ''], default: '' },
    // Domestic shipments: delivery PIN code (destCountry is 'India')
    receiverPin: { type: String, trim: true, match: /^[1-9][0-9]{5}$/ },
    senderPin: { type: String, trim: true, match: /^[1-9][0-9]{5}$/ },

    // Recorded by the delivery partner at the doorstep (real weight & the amount actually collected)
    pickupDetails: {
      actualWeight: { type: Number, min: 0 },
      length: { type: Number, min: 0 },
      width: { type: Number, min: 0 },
      height: { type: Number, min: 0 },
      chargeableWeight: { type: Number, min: 0 },
      serviceBrand: { type: String },
      amount: { type: Number, min: 0 },
      paymentMethod: { type: String, enum: ['upi', 'cash', 'later'] },
      // 'server' = amount worked out from the price list; 'driver' = no list price, office must check
      priceSource: { type: String, enum: ['server', 'driver'] },
      recordedAt: { type: Date },
      recordedBy: { type: String },
    },
    // Rapido-style pickup trip: the driver tapped "Start trip" and is on the way to collect the parcel
    pickupTrip: {
      startedAt: { type: Date },
      destLocation: { lat: Number, lng: Number, precise: { type: Boolean, default: false } },
      liveLocation: { lat: Number, lng: Number, heading: Number, timestamp: Date },
    },
    // Driver the office assigned to collect this pickup (empty = any driver can take it)
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Price shown to the customer incl. GST, in INR. Indicative only: final price is set at pickup weighing.
    quotedPrice: { type: Number, min: 0 },

    // Status
    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Cancelled'],
      default: 'Pending',
    },

    // Payment Info
    paymentStatus: {
      type: String,
      enum: ['Unpaid', 'Pending', 'Paid'],
      default: 'Unpaid',
    },
    paymentAmount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

bookingSchema.index({ email: 1 });
bookingSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
