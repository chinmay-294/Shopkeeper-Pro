const express = require('express');
const supplierController = require('../controllers/supplierController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', supplierController.listSuppliers);
router.get('/:id', supplierController.getSupplierById);
router.post('/', authorize('ADMIN', 'MANAGER'), supplierController.createSupplier);
router.put('/:id', authorize('ADMIN', 'MANAGER'), supplierController.updateSupplier);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), supplierController.deleteSupplier);
router.post('/:id/payments', authorize('ADMIN', 'MANAGER'), supplierController.recordPayment);

module.exports = router;
