const express = require('express');
const router = express.Router();
const { createRateLimiter } = require('../middleware/rateLimiter');
// A customer may email their own invoice a few times an hour (stops the business Gmail being used for spam)
const invoiceEmailLimiter = createRateLimiter({ name: 'invoice_email', windowMs: 60 * 60 * 1000, max: 5, message: 'Too many invoice emails. Please try again in an hour.' });
// At most 20 bookings an hour from one place (stops fake bulk bookings)
const bookingLimiter = createRateLimiter({ name: 'bookings', windowMs: 60 * 60 * 1000, max: 20, message: 'Too many bookings from this connection. Please call us to book more.' });
const { body } = require('express-validator');
const bookingController = require('../controllers/booking.controller');
const { protect } = require('../middleware/auth');
const { protectUser } = require('../middleware/userAuth');

router.post(
  '/',
  bookingLimiter,
  [
    body('senderName').trim().notEmpty().withMessage('Sender name is required.'),
    body('senderPhone').trim().notEmpty().withMessage('Sender phone is required.'),
    body('senderAddress').trim().notEmpty().withMessage('Pickup address is required.'),
    body('destCountry').trim().notEmpty().withMessage('Destination country is required.'),
    body('receiverName').trim().notEmpty().withMessage('Receiver name is required.'),
    body('receiverPhone').trim().notEmpty().withMessage('Receiver phone is required.'),
    // A parcel can't be delivered without a full delivery address (house, street, city, ZIP/PIN)
    body('receiverAddress').trim().isLength({ min: 8 }).withMessage('Please enter the full delivery address (house, street, city and ZIP / PIN code).'),
  ],
  bookingController.createBooking
);

router.get('/', protect, bookingController.getAllBookings);
router.patch('/:id', protect, bookingController.updateBookingStatus);
router.put('/:id/assign', protect, bookingController.assignBooking);

router.post(
  '/email-invoice',
  protectUser,
  invoiceEmailLimiter,
  [
    body('awb').trim().notEmpty().withMessage('AWB is required.'),
    body('email').isEmail().withMessage('Valid email is required.'),
  ],
  bookingController.sendEmailInvoice
);

module.exports = router;
