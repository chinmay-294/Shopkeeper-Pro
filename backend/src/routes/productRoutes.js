const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', productController.listProducts);
router.get('/lookup/:code', productController.lookupProduct);
router.get('/:id', productController.getProductById);
router.post('/', authorize('ADMIN', 'MANAGER'), productController.createProduct);
router.put('/:id', authorize('ADMIN', 'MANAGER'), productController.updateProduct);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), productController.deleteProduct);

module.exports = router;
