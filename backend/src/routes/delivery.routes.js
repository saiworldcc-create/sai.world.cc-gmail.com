const express = require('express');
const router = express.Router();
const deliveryController = require('../controllers/delivery.controller');
const { protectUser, restrictUserTo } = require('../middleware/userAuth');

const { handleUploadErrors } = require('../middleware/imageUpload');

// All routes here are protected and restricted to delivery_partner role
router.use(protectUser);
router.use(restrictUserTo('delivery_partner'));

router.get('/tasks', deliveryController.getTasks);
router.post('/tasks/:awb/accept', deliveryController.acceptJob);
router.post('/tasks/:awb/start-pickup', deliveryController.startPickupTrip);

// V2 Route Optimization
router.get('/optimize-route', deliveryController.optimizeRoutes);

router.put('/status/:awb', deliveryController.handleStatusUpdate);
router.put('/tasks/:awb/status', deliveryController.handleStatusUpdate);

router.post('/live-location', deliveryController.handleLiveLocation);
router.post('/location', deliveryController.handleLiveLocation);

router.post('/pod/:awb', deliveryController.handlePodUpload);

router.post('/pod/:awb/upload', handleUploadErrors('image'), deliveryController.handlePodImageUpload);
router.post('/tasks/:awb/upload-pod', handleUploadErrors('image'), deliveryController.handlePodImageUpload);

module.exports = router;
