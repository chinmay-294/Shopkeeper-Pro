const express = require('express');
const purchaseController = require('../controllers/purchaseController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', purchaseController.listPurchases);
router.get('/:id', purchaseController.getPurchaseById);
router.post('/', authorize('ADMIN', 'MANAGER'), purchaseController.createPurchase);
router.post('/:id/payments', authorize('ADMIN', 'MANAGER'), purchaseController.recordPayment);

module.exports = router;
