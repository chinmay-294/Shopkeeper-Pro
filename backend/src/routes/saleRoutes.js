const express = require('express');
const saleController = require('../controllers/saleController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', saleController.listSales);
router.get('/:id', saleController.getSaleById);
router.post('/', saleController.createSale);
router.post('/:id/return', saleController.returnOrCancelSale);

module.exports = router;
