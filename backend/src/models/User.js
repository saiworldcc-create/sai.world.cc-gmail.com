const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please add a name'],
    },
    email: {
      type: String,
      required: [true, 'Please add an email'],
      unique: true,
      lowercase: true,
      trim: true,
      // Allows + . - _ in the name part (e.g. ravi.k+shop@gmail.com) and long endings (.travel, .co.in)
      match: [
        /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/,
        'Please add a valid email',
      ],
    },
    // Switched off by the office (e.g. a driver who left): cannot log in
    isActive: { type: Boolean, default: true },
    // Password reset (only a hash of the emailed code is stored)
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
    // Logins issued before this time stop working (set when the password changes)
    passwordChangedAt: { type: Date },
    phone: {
      type: String,
    },
    password: {
      type: String,
      required: [true, 'Please add a password'],
      minlength: 6,
      select: false,
    },
    googleId: {
      type: String,
    },
    avatar: {
      type: String,
    },
    savedAddresses: [
      {
        label: String,
        address: String,
        city: String,
        country: String,
        postalCode: String,
      }
    ],
    role: {
      type: String,
      enum: ['customer', 'delivery_partner', 'vendor'],
      default: 'customer'
    },
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EcomShop'
    },
    // Phase 14: API Keys for Headless B2B Integrations
    apiKeys: [
      {
        key: String,        // old keys only (new keys are never stored in readable form)
        keyHash: String,    // fingerprint of the key (SHA-256)
        preview: String,    // e.g. sai_live_…4f2a, to recognise it in the list
        name: String,
        createdAt: { type: Date, default: Date.now },
        lastUsed: Date
      }
    ]
  },
  { timestamps: true }
);

// Encrypt password using bcrypt
// Only hash when the password itself was set or changed. (Before, every save re-hashed
// the already-hashed password, so editing a profile or address broke the login.)
UserSchema.pre('save', async function () {
  if (!this.isModified('password') || !this.password) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Match user entered password to hashed password in database
UserSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', UserSchema);
