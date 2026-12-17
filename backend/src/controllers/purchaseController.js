const purchaseService = require('../services/purchaseService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields, parsePositiveInt } = require('../middleware/validateMiddleware');

const listPurchases = asyncHandler(async (req, res) => {
  const purchases = await purchaseService.listPurchases(req.query);
  res.json({ success: true, data: purchases });
});

const getPurchaseById = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'purchase id');
  const purchase = await purchaseService.getPurchaseById(id);
  res.json({ success: true, data: purchase });
});

const createPurchase = asyncHandler(async (req, res) => {
  requireFields(req.body, ['supplierId', 'items']);
  const purchase = await purchaseService.createPurchase(req.body, req.user.id);
  res.status(201).json({ success: true, data: purchase });
});

const recordPayment = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'purchase id');
  requireFields(req.body, ['amount']);
  const purchase = await purchaseService.recordPurchasePayment(id, req.body, req.user.id);
  res.json({ success: true, data: purchase });
});

module.exports = {
  listPurchases,
  getPurchaseById,
  createPurchase,
  recordPayment,
};
