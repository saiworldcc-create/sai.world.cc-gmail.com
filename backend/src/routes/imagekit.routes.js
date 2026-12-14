const express = require('express');
const router = express.Router();
const imagekitController = require('../controllers/imagekit.controller');
const { protect, restrictTo } = require('../middleware/auth');
const { protectUser } = require('../middleware/userAuth');

const { handleUploadErrors } = require('../middleware/imageUpload');

// Admin routes: the media library, page editor and branding are super-admin pages
router.get('/auth', protect, restrictTo('super-admin'), imagekitController.getAuthParams);
router.post('/upload', protect, restrictTo('super-admin'), handleUploadErrors('file'), imagekitController.uploadImage);
router.get('/files', protect, restrictTo('super-admin'), imagekitController.listFiles);
router.delete('/files/:fileId', protect, restrictTo('super-admin'), imagekitController.deleteFile);

// Vendor/User routes
router.post('/vendor-upload', protectUser, handleUploadErrors('file'), imagekitController.uploadImage);

module.exports = router;
