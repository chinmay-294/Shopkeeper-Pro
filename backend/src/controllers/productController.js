const productService = require('../services/productService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields, parsePositiveInt } = require('../middleware/validateMiddleware');

const listProducts = asyncHandler(async (req, res) => {
  const products = await productService.listProducts(req.query);
  res.json({ success: true, data: products });
});

const getProductById = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'product id');
  const product = await productService.getProductById(id);
  res.json({ success: true, data: product });
});

const lookupProduct = asyncHandler(async (req, res) => {
  const code = req.params.code;
  const product = await productService.lookupProductByCode(code);
  res.json({ success: true, data: product });
});

const createProduct = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'productCode', 'categoryId', 'purchasePrice', 'sellingPrice']);
  const product = await productService.createProduct(req.body, req.user.id);
  res.status(201).json({ success: true, data: product });
});

const updateProduct = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'product id');
  const product = await productService.updateProduct(id, req.body, req.user.id);
  res.json({ success: true, data: product });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'product id');
  const result = await productService.deleteProduct(id);
  res.json({ success: true, data: result });
});

module.exports = {
  listProducts,
  getProductById,
  lookupProduct,
  createProduct,
  updateProduct,
  deleteProduct,
};
