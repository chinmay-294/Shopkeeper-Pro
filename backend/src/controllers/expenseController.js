const expenseService = require('../services/expenseService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields, parsePositiveInt } = require('../middleware/validateMiddleware');

const listExpenses = asyncHandler(async (req, res) => {
  const result = await expenseService.listExpenses(req.query);
  res.json({ success: true, data: result });
});

const createExpense = asyncHandler(async (req, res) => {
  requireFields(req.body, ['category', 'description', 'amount']);
  const expense = await expenseService.createExpense(req.body, req.user.id);
  res.status(201).json({ success: true, data: expense });
});

const updateExpense = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'expense id');
  const expense = await expenseService.updateExpense(id, req.body);
  res.json({ success: true, data: expense });
});

const deleteExpense = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'expense id');
  const result = await expenseService.deleteExpense(id);
  res.json({ success: true, data: result });
});

module.exports = {
  listExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
};
