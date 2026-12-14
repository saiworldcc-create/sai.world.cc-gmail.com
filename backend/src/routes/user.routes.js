const express = require('express');
const router = express.Router();
const { authLimiter, accountLimiter, formLimiter } = require('../middleware/rateLimiter');
const { body } = require('express-validator');
const userController = require('../controllers/user.controller');
const { protectUser } = require('../middleware/userAuth');

// @route   POST /api/v1/users/register
router.post(
  '/register',
  formLimiter,
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ],
  userController.registerUser
);

// @route   POST /api/v1/users/login
router.post(
  '/login',
  authLimiter, accountLimiter,
  [
    body('email').isEmail().withMessage('Valid email required'),
    body('password').notEmpty().withMessage('Password required'),
  ],
  userController.loginUser
);

// Forgot / reset password (email link)
router.post('/forgot-password', formLimiter, userController.forgotPassword);
router.post('/reset-password', authLimiter, userController.resetPassword);

// @route   POST /api/v1/users/google
router.post('/google', authLimiter, userController.googleLogin);

// @route   GET /api/v1/users/me
router.get('/me', protectUser, userController.getMe);

// @route   GET /api/v1/users/shipments (Customer portal history)
router.get('/shipments', protectUser, userController.getUserShipments);

// Profile & saved addresses (signed-in customer only; every change is limited to their own account)
router.put('/me', protectUser, userController.updateMe);
router.post('/me/addresses', protectUser, userController.addAddress);
router.delete('/me/addresses/:id', protectUser, userController.deleteAddress);

module.exports = router;
