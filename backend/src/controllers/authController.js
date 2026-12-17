const authService = require('../services/authService');
const { asyncHandler } = require('../utils/helpers');
const { requireFields, parsePositiveInt } = require('../middleware/validateMiddleware');

const register = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'email', 'password']);
  const result = await authService.register(req.body);
  res.status(201).json({ success: true, data: result });
});

const login = asyncHandler(async (req, res) => {
  requireFields(req.body, ['email', 'password']);
  const result = await authService.login(req.body);
  res.json({ success: true, data: result });
});

const getProfile = asyncHandler(async (req, res) => {
  const user = await authService.getProfile(req.user.id);
  res.json({ success: true, data: user });
});

const listUsers = asyncHandler(async (req, res) => {
  const users = await authService.listUsers();
  res.json({ success: true, data: users });
});

const createStaffUser = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'email', 'password']);
  const user = await authService.createStaffUser(req.body);
  res.status(201).json({ success: true, data: user });
});

const updateUser = asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id, 'user id');
  const user = await authService.updateUser(id, req.body, req.user.id);
  res.json({ success: true, data: user });
});

module.exports = {
  register,
  login,
  getProfile,
  listUsers,
  createStaffUser,
  updateUser,
};
