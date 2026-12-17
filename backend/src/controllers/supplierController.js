const supplierService = require('../services/supplierService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields, parsePositiveInt } = require('../middleware/validateMiddleware');

const listSuppliers = asyncHandler(async (req, res) => {
  const suppliers = await supplierService.listSuppliers(req.query);
  res.json({ success: true, data: suppliers });
});

const getSupplierById = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'supplier id');
  const supplier = await supplierService.getSupplierById(id);
  res.json({ success: true, data: supplier });
});

const createSupplier = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'phone']);
  const supplier = await supplierService.createSupplier(req.body);
  res.status(201).json({ success: true, data: supplier });
});

const updateSupplier = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'supplier id');
  const supplier = await supplierService.updateSupplier(id, req.body);
  res.json({ success: true, data: supplier });
});

const deleteSupplier = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'supplier id');
  const result = await supplierService.deleteSupplier(id);
  res.json({ success: true, data: result });
});

const recordPayment = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'supplier id');
  requireFields(req.body, ['amount']);
  const result = await supplierService.recordSupplierPayment(id, req.body, req.user.id);
  res.status(201).json({ success: true, data: result });
});

module.exports = {
  listSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  recordPayment,
};
