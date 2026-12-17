const express = require('express');
const categoryController = require('../controllers/categoryController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', categoryController.listCategories);
router.post('/', authorize('ADMIN', 'MANAGER'), categoryController.createCategory);
router.put('/:id', authorize('ADMIN', 'MANAGER'), categoryController.updateCategory);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), categoryController.deleteCategory);

module.exports = router;
