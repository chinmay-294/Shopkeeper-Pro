const express = require('express');
const inventoryController = require('../controllers/inventoryController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', inventoryController.getInventoryOverview);
router.get('/movements', inventoryController.getStockMovements);
router.post('/adjust', authorize('ADMIN', 'MANAGER'), inventoryController.adjustStock);

module.exports = router;
