const reportService = require('../services/reportService');
const { asyncHandler } = require('../utils/helpers');

const getSalesReport = asyncHandler(async (req, res) => {
  const data = await reportService.getSalesReport(req.query);
  res.json({ success: true, data });
});

const getPurchaseReport = asyncHandler(async (req, res) => {
  const data = await reportService.getPurchaseReport(req.query);
  res.json({ success: true, data });
});

const getExpenseReport = asyncHandler(async (req, res) => {
  const data = await reportService.getExpenseReport(req.query);
  res.json({ success: true, data });
});

const getProfitLossReport = asyncHandler(async (req, res) => {
  const data = await reportService.getProfitLossReport(req.query);
  res.json({ success: true, data });
});

const getBestSellingReport = asyncHandler(async (req, res) => {
  const data = await reportService.getBestSellingProductsReport(req.query);
  res.json({ success: true, data });
});

const getInventoryReport = asyncHandler(async (req, res) => {
  const data = await reportService.getInventoryReport(req.query);
  res.json({ success: true, data });
});

const getCustomerReport = asyncHandler(async (req, res) => {
  const data = await reportService.getCustomerPurchaseReport(req.query);
  res.json({ success: true, data });
});

const exportCsv = asyncHandler(async (req, res) => {
  const { filename, csv } = await reportService.exportReportCsv(req.params.type, req.query);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});

module.exports = {
  getSalesReport,
  getPurchaseReport,
  getExpenseReport,
  getProfitLossReport,
  getBestSellingReport,
  getInventoryReport,
  getCustomerReport,
  exportCsv,
};
