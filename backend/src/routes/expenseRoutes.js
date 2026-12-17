const express = require('express');
const expenseController = require('../controllers/expenseController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', expenseController.listExpenses);
router.post('/', expenseController.createExpense);
router.put('/:id', authorize('ADMIN', 'MANAGER'), expenseController.updateExpense);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), expenseController.deleteExpense);

module.exports = router;
