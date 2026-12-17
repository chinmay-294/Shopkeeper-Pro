const saleService = require('../services/saleService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields, parsePositiveInt } = require('../middleware/validateMiddleware');

const listSales = asyncHandler(async (req, res) => {
  const sales = await saleService.listSales(req.query);
  res.json({ success: true, data: sales });
});

const getSaleById = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'sale id');
  const sale = await saleService.getSaleById(id);
  res.json({ success: true, data: sale });
});

const createSale = asyncHandler(async (req, res) => {
  requireFields(req.body, ['items', 'paymentMethod']);
  const sale = await saleService.createSale(req.body, req.user.id);
  res.status(201).json({ success: true, data: sale });
});

const returnOrCancelSale = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'sale id');
  const sale = await saleService.cancelOrReturnSale(id, req.body, req.user.id);
  res.json({ success: true, data: sale });
});

module.exports = {
  listSales,
  getSaleById,
  createSale,
  returnOrCancelSale,
};
