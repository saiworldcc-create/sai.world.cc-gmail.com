const express = require('express');
const router = express.Router();
const contentController = require('../controllers/content.controller');
const { protect, restrictTo } = require('../middleware/auth');

router.get('/:page', contentController.getPageContent);
router.get('/', protect, contentController.getAllPages);
router.put('/:page', protect, restrictTo('super-admin'), contentController.updatePageContent);
router.patch('/:page', protect, restrictTo('super-admin'), contentController.patchPageContent);

module.exports = router;
