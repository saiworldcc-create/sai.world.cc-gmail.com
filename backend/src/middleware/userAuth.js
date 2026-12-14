const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protectUser = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized to access this route' });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id);
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'User no longer exists' });
    }
    if (req.user.isActive === false) {
      return res.status(401).json({ success: false, message: 'This account has been switched off. Please contact the Sai office.' });
    }
    // Password changed after this login was issued (e.g. reset): the old login no longer works
    if (req.user.passwordChangedAt && decoded.iat * 1000 < new Date(req.user.passwordChangedAt).getTime() - 1000) {
      return res.status(401).json({ success: false, message: 'Your password was changed. Please log in again.' });
    }
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Not authorized' });
  }
};

const restrictUserTo = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    }
    next();
  };
};

module.exports = { protectUser, restrictUserTo };
