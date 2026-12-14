const express = require('express');
const router = express.Router();
const ratesController = require('../controllers/rates.controller');
const domesticRates = require('../controllers/domesticRates.controller');

router.get('/', ratesController.legacyGet);
router.get('/countries', ratesController.getCountries);
router.post('/calculate', ratesController.calculateRates);
router.post('/domestic/calculate', domesticRates.calculateDomestic);

module.exports = router;
