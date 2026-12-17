const categoryService = require('../services/categoryService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields, parsePositiveInt } = require('../middleware/validateMiddleware');

const listCategories = asyncHandler(async (req, res) => {
  const categories = await categoryService.listCategories();
  res.json({ success: true, data: categories });
});

const createCategory = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name']);
  const category = await categoryService.createCategory(req.body);
  res.status(201).json({ success: true, data: category });
});

const updateCategory = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'category id');
  const category = await categoryService.updateCategory(id, req.body);
  res.json({ success: true, data: category });
});

const deleteCategory = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'category id');
  const result = await categoryService.deleteCategory(id);
  res.json({ success: true, data: result });
});

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
