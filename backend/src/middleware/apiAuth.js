const User = require('../models/User');

exports.requireApiKey = async (req, res, next) => {
  try {
    const apiKey = req.header('x-api-key');
    if (!apiKey) {
      return res.status(401).json({ success: false, message: 'API Key missing. Provide x-api-key in headers.' });
    }

    // Find vendor who owns this active API key
    const hash = require('crypto').createHash('sha256').update(String(apiKey)).digest('hex');
    const user = await User.findOne({
      role: 'vendor',
      $or: [{ 'apiKeys.keyHash': hash }, { 'apiKeys.key': String(apiKey) }], // old keys still work until revoked
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid or revoked API Key.' });
    }

    // Sellers still waiting for approval (or rejected) can't create shipments through the API
    const EcomShop = require('../models/EcomShop');
    const shop = user.shopId ? await EcomShop.findById(user.shopId).select('kycStatus') : null;
    if (!shop || shop.kycStatus !== 'Approved') {
      return res.status(403).json({ success: false, message: 'Your shop is waiting for approval by Sai.' });
    }

    req.vendor = user;
    next();
  } catch (err) {
    console.error('API Auth Error:', err);
    res.status(500).json({ success: false, message: 'API Authentication failed' });
  }
};
