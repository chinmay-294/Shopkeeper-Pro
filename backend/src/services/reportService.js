const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');
const { roundMoney, parseDateRange, toCsv } = require('../utils/helpers');

function getPeriodKey(dateInput, period) {
  const d = new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');

  if (period === 'yearly') return `${y}`;
  if (period === 'monthly') return `${y}-${m}`;
  if (period === 'weekly') {
    const startOfYear = new Date(y, 0, 1);
    const diffDays = Math.floor((d - startOfYear) / (24 * 60 * 60 * 1000));
    const week = String(Math.ceil((diffDays + startOfYear.getDay() + 1) / 7)).padStart(2, '0');
    return `${y}-W${week}`;
  }
  return `${y}-${m}-${day}`;
}

async function getSalesReport({ period = 'daily', startDate, endDate }) {
  const dateRange = parseDateRange(startDate, endDate);
  const where = {
    ...(dateRange ? { saleDate: dateRange } : {}),
  };

  const sales = await prisma.sale.findMany({
    where,
    include: {
      customer: { select: { name: true } },
      items: true,
    },
    orderBy: { saleDate: 'desc' },
  });

  const completed = sales.filter((s) => s.status === 'COMPLETED');
  const returned = sales.filter((s) => s.status !== 'COMPLETED');

  const bucketMap = new Map();
  for (const sale of completed) {
    const key = getPeriodKey(sale.saleDate, period);
    const bucket = bucketMap.get(key) || {
      period: key,
      invoiceCount: 0,
      grossAmount: 0,
      discountAmount: 0,
      taxAmount: 0,
      netRevenue: 0,
      cogs: 0,
      grossProfit: 0,
    };

    const saleCogs = roundMoney(sale.items.reduce((sum, i) => sum + i.costPrice * i.quantity, 0));
    bucket.invoiceCount += 1;
    bucket.grossAmount = roundMoney(bucket.grossAmount + sale.subtotal);
    bucket.discountAmount = roundMoney(bucket.discountAmount + sale.discountAmount);
    bucket.taxAmount = roundMoney(bucket.taxAmount + sale.taxAmount);
    bucket.netRevenue = roundMoney(bucket.netRevenue + sale.totalAmount);
    bucket.cogs = roundMoney(bucket.cogs + saleCogs);
    bucket.grossProfit = roundMoney(bucket.netRevenue - bucket.cogs);
    bucketMap.set(key, bucket);
  }

  const grouped = Array.from(bucketMap.values()).sort((a, b) => a.period.localeCompare(b.period));
  const totalRevenue = roundMoney(completed.reduce((s, x) => s + x.totalAmount, 0));
  const totalReturns = roundMoney(returned.reduce((s, x) => s + x.totalAmount, 0));
  const totalTax = roundMoney(completed.reduce((s, x) => s + x.taxAmount, 0));
  const totalDiscounts = roundMoney(completed.reduce((s, x) => s + x.discountAmount, 0));

  return {
    period,
    summary: {
      totalInvoices: completed.length,
      returnedOrCancelledCount: returned.length,
      totalRevenue,
      totalReturns,
      totalTax,
      totalDiscounts,
    },
    grouped,
    records: sales,
  };
}

async function getPurchaseReport({ startDate, endDate, supplierId }) {
  const dateRange = parseDateRange(startDate, endDate);
  const where = {
    ...(dateRange ? { purchaseDate: dateRange } : {}),
    ...(supplierId ? { supplierId: Number(supplierId) } : {}),
  };

  const purchases = await prisma.purchase.findMany({
    where,
    include: {
      supplier: { select: { id: true, name: true } },
      items: true,
    },
    orderBy: { purchaseDate: 'desc' },
  });

  const totalAmount = roundMoney(purchases.reduce((s, p) => s + p.totalAmount, 0));
  const totalPaid = roundMoney(purchases.reduce((s, p) => s + p.paidAmount, 0));
  const totalPending = roundMoney(totalAmount - totalPaid);

  return {
    summary: {
      purchaseCount: purchases.length,
      totalAmount,
      totalPaid,
      totalPending,
    },
    records: purchases,
  };
}

async function getExpenseReport({ startDate, endDate, category }) {
  const dateRange = parseDateRange(startDate, endDate);
  const where = {
    ...(dateRange ? { expenseDate: dateRange } : {}),
    ...(category ? { category } : {}),
  };

  const expenses = await prisma.expense.findMany({
    where,
    include: { user: { select: { name: true } } },
    orderBy: { expenseDate: 'desc' },
  });

  const byCategoryMap = new Map();
  for (const exp of expenses) {
    const existing = byCategoryMap.get(exp.category) || { category: exp.category, count: 0, total: 0 };
    existing.count += 1;
    existing.total = roundMoney(existing.total + exp.amount);
    byCategoryMap.set(exp.category, existing);
  }

  return {
    summary: {
      expenseCount: expenses.length,
      totalAmount: roundMoney(expenses.reduce((s, e) => s + e.amount, 0)),
    },
    byCategory: Array.from(byCategoryMap.values()).sort((a, b) => b.total - a.total),
    records: expenses,
  };
}

async function getProfitLossReport({ startDate, endDate }) {
  const saleDateRange = parseDateRange(startDate, endDate);
  const expenseDateRange = parseDateRange(startDate, endDate);
  const purchaseDateRange = parseDateRange(startDate, endDate);

  const [sales, expenses, purchases] = await Promise.all([
    prisma.sale.findMany({
      where: saleDateRange ? { saleDate: saleDateRange } : {},
      include: { items: true },
    }),
    prisma.expense.findMany({
      where: expenseDateRange ? { expenseDate: expenseDateRange } : {},
    }),
    prisma.purchase.findMany({
      where: purchaseDateRange ? { purchaseDate: purchaseDateRange } : {},
    }),
  ]);

  const completedSales = sales.filter((s) => s.status === 'COMPLETED');
  const returnedSales = sales.filter((s) => s.status !== 'COMPLETED');

  const grossSales = roundMoney(
    sales.reduce((sum, s) => sum + s.totalAmount, 0)
  );
  const returnsAndCancellations = roundMoney(
    returnedSales.reduce((sum, s) => sum + s.totalAmount, 0)
  );
  const netSales = roundMoney(
    completedSales.reduce((sum, s) => sum + s.totalAmount, 0)
  );
  const taxCollected = roundMoney(
    completedSales.reduce((sum, s) => sum + s.taxAmount, 0)
  );
  const discountsGiven = roundMoney(
    completedSales.reduce((sum, s) => sum + s.discountAmount, 0)
  );
  const costOfGoodsSold = roundMoney(
    completedSales.reduce(
      (sum, s) => sum + s.items.reduce((itemSum, i) => itemSum + i.costPrice * i.quantity, 0),
      0
    )
  );
  const grossProfit = roundMoney(netSales - costOfGoodsSold);
  const totalExpenses = roundMoney(expenses.reduce((sum, e) => sum + e.amount, 0));
  const totalPurchases = roundMoney(purchases.reduce((sum, p) => sum + p.totalAmount, 0));
  const netProfit = roundMoney(grossProfit - totalExpenses);
  const profitMarginPercent = netSales > 0 ? roundMoney((netProfit / netSales) * 100) : 0;

  const expenseBreakdownMap = new Map();
  for (const e of expenses) {
    const cur = expenseBreakdownMap.get(e.category) || 0;
    expenseBreakdownMap.set(e.category, roundMoney(cur + e.amount));
  }

  return {
    summary: {
      grossSales,
      returnsAndCancellations,
      netSales,
      discountsGiven,
      taxCollected,
      costOfGoodsSold,
      grossProfit,
      totalExpenses,
      totalPurchases,
      netProfit,
      profitMarginPercent,
      completedSaleCount: completedSales.length,
      returnedSaleCount: returnedSales.length,
    },
    expenseBreakdown: Array.from(expenseBreakdownMap.entries()).map(([category, amount]) => ({
      category,
      amount,
    })),
  };
}

async function getBestSellingProductsReport({ startDate, endDate, limit = 20 }) {
  const dateRange = parseDateRange(startDate, endDate);
  const items = await prisma.saleItem.findMany({
    where: {
      sale: {
        status: 'COMPLETED',
        ...(dateRange ? { saleDate: dateRange } : {}),
      },
    },
    include: {
      product: {
        select: {
          id: true,
          productCode: true,
          quantity: true,
          category: { select: { name: true } },
        },
      },
    },
  });

  const map = new Map();
  for (const item of items) {
    const existing = map.get(item.productId) || {
      productId: item.productId,
      productName: item.productName,
      productCode: item.product?.productCode || '-',
      category: item.product?.category?.name || '-',
      currentStock: item.product?.quantity ?? 0,
      quantitySold: 0,
      totalRevenue: 0,
      totalCost: 0,
      totalProfit: 0,
    };
    existing.quantitySold += item.quantity;
    existing.totalRevenue = roundMoney(existing.totalRevenue + item.totalPrice);
    existing.totalCost = roundMoney(existing.totalCost + item.costPrice * item.quantity);
    existing.totalProfit = roundMoney(existing.totalRevenue - existing.totalCost);
    map.set(item.productId, existing);
  }

  return Array.from(map.values())
    .sort((a, b) => b.quantitySold - a.quantitySold)
    .slice(0, Number(limit) || 20);
}

async function getInventoryReport({ categoryId, stockStatus }) {
  const where = { isActive: true };
  if (categoryId) where.categoryId = Number(categoryId);

  const products = await prisma.product.findMany({
    where,
    include: { category: { select: { name: true } } },
    orderBy: { name: 'asc' },
  });

  let rows = products.map((p) => {
    let status = 'IN_STOCK';
    if (p.quantity <= 0) status = 'OUT_OF_STOCK';
    else if (p.quantity <= p.minStockLevel) status = 'LOW_STOCK';

    return {
      id: p.id,
      productCode: p.productCode,
      name: p.name,
      category: p.category?.name || '-',
      quantity: p.quantity,
      minStockLevel: p.minStockLevel,
      unit: p.unit,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      stockValue: roundMoney(p.quantity * p.purchasePrice),
      potentialRevenue: roundMoney(p.quantity * p.sellingPrice),
      status,
    };
  });

  if (stockStatus) {
    const s = stockStatus.toUpperCase();
    rows = rows.filter((r) => r.status === s);
  }

  return {
    summary: {
      totalItems: rows.length,
      totalUnits: rows.reduce((s, r) => s + r.quantity, 0),
      totalStockCostValue: roundMoney(rows.reduce((s, r) => s + r.stockValue, 0)),
      totalPotentialRevenue: roundMoney(rows.reduce((s, r) => s + r.potentialRevenue, 0)),
    },
    records: rows,
  };
}

async function getCustomerPurchaseReport({ startDate, endDate }) {
  const dateRange = parseDateRange(startDate, endDate);
  const customers = await prisma.customer.findMany({
    include: {
      sales: {
        where: {
          status: 'COMPLETED',
          ...(dateRange ? { saleDate: dateRange } : {}),
        },
        orderBy: { saleDate: 'desc' },
      },
    },
    orderBy: { name: 'asc' },
  });

  return customers.map((c) => {
    const totalSpent = roundMoney(c.sales.reduce((s, x) => s + x.totalAmount, 0));
    const totalPaid = roundMoney(c.sales.reduce((s, x) => s + x.paidAmount, 0));
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email || '-',
      orderCount: c.sales.length,
      totalSpent,
      totalPaid,
      outstandingBalance: roundMoney(c.outstandingBalance),
      lastPurchaseDate: c.sales[0]?.saleDate || null,
    };
  });
}

async function exportReportCsv(type, query) {
  switch (type) {
    case 'sales': {
      const report = await getSalesReport(query);
      const csv = toCsv(
        [
          { label: 'Invoice Number', key: 'invoiceNumber' },
          { label: 'Date', value: (r) => new Date(r.saleDate).toISOString().split('T')[0] },
          { label: 'Customer', value: (r) => r.customer?.name || 'Walk-in' },
          { label: 'Status', key: 'status' },
          { label: 'Payment Method', key: 'paymentMethod' },
          { label: 'Payment Status', key: 'paymentStatus' },
          { label: 'Subtotal', key: 'subtotal' },
          { label: 'Discount', key: 'discountAmount' },
          { label: 'Tax', key: 'taxAmount' },
          { label: 'Total Amount', key: 'totalAmount' },
          { label: 'Paid Amount', key: 'paidAmount' },
        ],
        report.records
      );
      return { filename: 'sales-report.csv', csv };
    }
    case 'purchases': {
      const report = await getPurchaseReport(query);
      const csv = toCsv(
        [
          { label: 'Purchase Number', key: 'purchaseNumber' },
          { label: 'Date', value: (r) => new Date(r.purchaseDate).toISOString().split('T')[0] },
          { label: 'Supplier', value: (r) => r.supplier?.name || '-' },
          { label: 'Payment Status', key: 'paymentStatus' },
          { label: 'Total Amount', key: 'totalAmount' },
          { label: 'Paid Amount', key: 'paidAmount' },
        ],
        report.records
      );
      return { filename: 'purchase-report.csv', csv };
    }
    case 'expenses': {
      const report = await getExpenseReport(query);
      const csv = toCsv(
        [
          { label: 'Date', value: (r) => new Date(r.expenseDate).toISOString().split('T')[0] },
          { label: 'Category', key: 'category' },
          { label: 'Description', key: 'description' },
          { label: 'Payment Method', key: 'paymentMethod' },
          { label: 'Amount', key: 'amount' },
        ],
        report.records
      );
      return { filename: 'expense-report.csv', csv };
    }
    case 'profit-loss': {
      const report = await getProfitLossReport(query);
      const rows = [
        { metric: 'Gross Sales', amount: report.summary.grossSales },
        { metric: 'Returns & Cancellations', amount: report.summary.returnsAndCancellations },
        { metric: 'Net Sales Revenue', amount: report.summary.netSales },
        { metric: 'Discounts Given', amount: report.summary.discountsGiven },
        { metric: 'Tax Collected', amount: report.summary.taxCollected },
        { metric: 'Cost of Goods Sold (COGS)', amount: report.summary.costOfGoodsSold },
        { metric: 'Gross Profit', amount: report.summary.grossProfit },
        { metric: 'Total Operating Expenses', amount: report.summary.totalExpenses },
        { metric: 'Net Profit', amount: report.summary.netProfit },
        { metric: 'Profit Margin (%)', amount: report.summary.profitMarginPercent },
      ];
      const csv = toCsv(
        [
          { label: 'Metric', key: 'metric' },
          { label: 'Value', key: 'amount' },
        ],
        rows
      );
      return { filename: 'profit-loss-report.csv', csv };
    }
    case 'best-selling': {
      const rows = await getBestSellingProductsReport(query);
      const csv = toCsv(
        [
          { label: 'Product Code', key: 'productCode' },
          { label: 'Product Name', key: 'productName' },
          { label: 'Category', key: 'category' },
          { label: 'Quantity Sold', key: 'quantitySold' },
          { label: 'Total Revenue', key: 'totalRevenue' },
          { label: 'Total Cost', key: 'totalCost' },
          { label: 'Gross Profit', key: 'totalProfit' },
          { label: 'Current Stock', key: 'currentStock' },
        ],
        rows
      );
      return { filename: 'best-selling-products.csv', csv };
    }
    case 'inventory': {
      const report = await getInventoryReport(query);
      const csv = toCsv(
        [
          { label: 'Product Code', key: 'productCode' },
          { label: 'Name', key: 'name' },
          { label: 'Category', key: 'category' },
          { label: 'Quantity', key: 'quantity' },
          { label: 'Min Stock', key: 'minStockLevel' },
          { label: 'Unit', key: 'unit' },
          { label: 'Purchase Price', key: 'purchasePrice' },
          { label: 'Selling Price', key: 'sellingPrice' },
          { label: 'Stock Value', key: 'stockValue' },
          { label: 'Status', key: 'status' },
        ],
        report.records
      );
      return { filename: 'inventory-report.csv', csv };
    }
    case 'customers': {
      const rows = await getCustomerPurchaseReport(query);
      const csv = toCsv(
        [
          { label: 'Customer Name', key: 'name' },
          { label: 'Phone', key: 'phone' },
          { label: 'Email', key: 'email' },
          { label: 'Orders', key: 'orderCount' },
          { label: 'Total Spent', key: 'totalSpent' },
          { label: 'Total Paid', key: 'totalPaid' },
          { label: 'Outstanding Balance', key: 'outstandingBalance' },
        ],
        rows
      );
      return { filename: 'customer-purchase-report.csv', csv };
    }
    default:
      throw new AppError(`Unsupported report export type: ${type}`, 400);
  }
}

module.exports = {
  getSalesReport,
  getPurchaseReport,
  getExpenseReport,
  getProfitLossReport,
  getBestSellingProductsReport,
  getInventoryReport,
  getCustomerPurchaseReport,
  exportReportCsv,
};
