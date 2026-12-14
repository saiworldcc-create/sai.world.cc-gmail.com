// Password comes from the VENDOR_PASSWORD environment variable (no built-in default).
const vendorPassword = () => { if (!process.env.VENDOR_PASSWORD) { console.error('Set VENDOR_PASSWORD first.'); process.exit(1); } return process.env.VENDOR_PASSWORD; };
const mongoose = require('mongoose');
require('dotenv').config();
const User = require('./src/models/User');

async function fix() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const vendors = await User.find({ role: 'vendor' });
    
    for (const vendor of vendors) {
      // The pre('save') hook will automatically hash vendorPassword() properly.
      vendor.password = vendorPassword();
      await vendor.save();
      console.log(`Reset password for vendor ${vendor.email} to vendorPassword()`);
    }
    
    console.log('All vendor passwords have been reset successfully.');
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
fix();
