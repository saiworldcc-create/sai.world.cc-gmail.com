const express = require('express');
const router = express.Router();
const pdfController = require('../controllers/pdf.controller');
const { protect } = require('../middleware/auth');

// Shipping label (has full names, phones and addresses): staff only
router.get('/awb/:awb', protect, pdfController.generateAWB);

module.exports = router;
