const dashboardService = require('../services/dashboardService');
const { asyncHandler } = require('../utils/helpers');

const getDashboardSummary = asyncHandler(async (req, res) => {
  const data = await dashboardService.getDashboardSummary();
  res.json({ success: true, data });
});

module.exports = {
  getDashboardSummary,
};
