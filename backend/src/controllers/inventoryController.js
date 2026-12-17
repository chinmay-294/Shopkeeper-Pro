const inventoryService = require('../services/inventoryService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields } = require('../middleware/validateMiddleware');

const getInventoryOverview = asyncHandler(async (req, res) => {
  const data = await inventoryService.getInventoryOverview(req.query);
  res.json({ success: true, data });
});

const adjustStock = asyncHandler(async (req, res) => {
  requireFields(req.body, ['productId', 'type', 'quantity', 'reason']);
  const data = await inventoryService.adjustStock(req.body, req.user.id);
  res.status(201).json({ success: true, data });
});

const getStockMovements = asyncHandler(async (req, res) => {
  const movements = await inventoryService.getStockMovements(req.query);
  res.json({ success: true, data: movements });
});

module.exports = {
  getInventoryOverview,
  adjustStock,
  getStockMovements,
};
