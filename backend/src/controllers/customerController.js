const customerService = require('../services/customerService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields, parsePositiveInt } = require('../middleware/validateMiddleware');

const listCustomers = asyncHandler(async (req, res) => {
  const customers = await customerService.listCustomers(req.query);
  res.json({ success: true, data: customers });
});

const getCustomerById = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'customer id');
  const customer = await customerService.getCustomerById(id);
  res.json({ success: true, data: customer });
});

const createCustomer = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'phone']);
  const customer = await customerService.createCustomer(req.body);
  res.status(201).json({ success: true, data: customer });
});

const updateCustomer = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'customer id');
  const customer = await customerService.updateCustomer(id, req.body);
  res.json({ success: true, data: customer });
});

const deleteCustomer = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'customer id');
  const result = await customerService.deleteCustomer(id);
  res.json({ success: true, data: result });
});

const recordPayment = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'customer id');
  requireFields(req.body, ['amount']);
  const result = await customerService.recordCustomerPayment(id, req.body, req.user.id);
  res.status(201).json({ success: true, data: result });
});

module.exports = {
  listCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  recordPayment,
};
