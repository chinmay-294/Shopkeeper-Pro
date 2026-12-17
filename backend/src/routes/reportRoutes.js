const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/sales', reportController.getSalesReport);
router.get('/purchases', reportController.getPurchaseReport);
router.get('/expenses', reportController.getExpenseReport);
router.get('/profit-loss', reportController.getProfitLossReport);
router.get('/best-selling', reportController.getBestSellingReport);
router.get('/inventory', reportController.getInventoryReport);
router.get('/customers', reportController.getCustomerReport);
router.get('/export/:type', reportController.exportCsv);

module.exports = router;
