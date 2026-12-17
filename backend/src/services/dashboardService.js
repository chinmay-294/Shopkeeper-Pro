const { prisma } = require('../config/database');
const { roundMoney } = require('../utils/helpers');

function formatDateKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMonthKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

async function getDashboardSummary() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const fourteenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13, 0, 0, 0, 0);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);

  const [
    completedSalesAll,
    purchasesAll,
    expensesAll,
    activeProducts,
    totalCustomers,
    recentTransactions,
    recentCustomerSales,
  ] = await Promise.all([
    prisma.sale.findMany({
      where: { status: 'COMPLETED' },
      include: { items: true },
      orderBy: { saleDate: 'desc' },
    }),
    prisma.purchase.findMany({
      select: { id: true, totalAmount: true, purchaseDate: true },
    }),
    prisma.expense.findMany({
      select: { id: true, amount: true, expenseDate: true },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      include: { category: { select: { name: true } } },
    }),
    prisma.customer.count(),
    prisma.sale.findMany({
      take: 8,
      orderBy: { saleDate: 'desc' },
      include: {
        customer: { select: { id: true, name: true } },
        user: { select: { id: true, name: true } },
      },
    }),
    prisma.sale.findMany({
      where: { customerId: { not: null } },
      take: 8,
      orderBy: { saleDate: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true, outstandingBalance: true } },
      },
    }),
  ]);

  // Metrics calculated directly from SQLite records
  const totalSalesToday = roundMoney(
    completedSalesAll
      .filter((s) => new Date(s.saleDate) >= startOfToday)
      .reduce((sum, s) => sum + s.totalAmount, 0)
  );

  const monthSales = completedSalesAll.filter((s) => new Date(s.saleDate) >= startOfMonth);
  const totalSalesThisMonth = roundMoney(monthSales.reduce((sum, s) => sum + s.totalAmount, 0));

  const totalPurchases = roundMoney(purchasesAll.reduce((sum, p) => sum + p.totalAmount, 0));
  const totalPurchasesThisMonth = roundMoney(
    purchasesAll
      .filter((p) => new Date(p.purchaseDate) >= startOfMonth)
      .reduce((sum, p) => sum + p.totalAmount, 0)
  );

  const totalExpenses = roundMoney(expensesAll.reduce((sum, e) => sum + e.amount, 0));
  const totalExpensesThisMonth = roundMoney(
    expensesAll
      .filter((e) => new Date(e.expenseDate) >= startOfMonth)
      .reduce((sum, e) => sum + e.amount, 0)
  );

  // Net Profit (All-time & This Month): Net Completed Revenue - COGS - Operating Expenses
  const totalSalesAll = roundMoney(completedSalesAll.reduce((sum, s) => sum + s.totalAmount, 0));
  const totalCogsAll = roundMoney(
    completedSalesAll.reduce(
      (sum, s) => sum + s.items.reduce((iSum, item) => iSum + item.costPrice * item.quantity, 0),
      0
    )
  );
  const netProfit = roundMoney(totalSalesAll - totalCogsAll - totalExpenses);

  const monthCogs = roundMoney(
    monthSales.reduce(
      (sum, s) => sum + s.items.reduce((iSum, item) => iSum + item.costPrice * item.quantity, 0),
      0
    )
  );
  const netProfitThisMonth = roundMoney(totalSalesThisMonth - monthCogs - totalExpensesThisMonth);

  const lowStockList = activeProducts
    .filter((p) => p.quantity <= p.minStockLevel)
    .sort((a, b) => a.quantity - b.quantity);

  // Daily Sales Chart (last 14 days)
  const dailyMap = new Map();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = formatDateKey(d);
    dailyMap.set(key, {
      date: key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      sales: 0,
      profit: 0,
      orders: 0,
    });
  }

  for (const sale of completedSalesAll) {
    const sDate = new Date(sale.saleDate);
    if (sDate >= fourteenDaysAgo) {
      const key = formatDateKey(sDate);
      const bucket = dailyMap.get(key);
      if (bucket) {
        const cogs = sale.items.reduce((sum, item) => sum + item.costPrice * item.quantity, 0);
        bucket.sales = roundMoney(bucket.sales + sale.totalAmount);
        bucket.profit = roundMoney(bucket.profit + (sale.totalAmount - cogs));
        bucket.orders += 1;
      }
    }
  }

  // Monthly Chart (last 6 months)
  const monthlyMap = new Map();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = formatMonthKey(d);
    monthlyMap.set(key, {
      month: key,
      label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
      sales: 0,
      purchases: 0,
      expenses: 0,
    });
  }

  for (const sale of completedSalesAll) {
    const d = new Date(sale.saleDate);
    if (d >= sixMonthsAgo) {
      const bucket = monthlyMap.get(formatMonthKey(d));
      if (bucket) bucket.sales = roundMoney(bucket.sales + sale.totalAmount);
    }
  }
  for (const pur of purchasesAll) {
    const d = new Date(pur.purchaseDate);
    if (d >= sixMonthsAgo) {
      const bucket = monthlyMap.get(formatMonthKey(d));
      if (bucket) bucket.purchases = roundMoney(bucket.purchases + pur.totalAmount);
    }
  }
  for (const exp of expensesAll) {
    const d = new Date(exp.expenseDate);
    if (d >= sixMonthsAgo) {
      const bucket = monthlyMap.get(formatMonthKey(d));
      if (bucket) bucket.expenses = roundMoney(bucket.expenses + exp.amount);
    }
  }

  // Top-selling products
  const topProductMap = new Map();
  for (const sale of completedSalesAll) {
    for (const item of sale.items) {
      const existing = topProductMap.get(item.productId) || {
        productId: item.productId,
        productName: item.productName,
        quantitySold: 0,
        revenue: 0,
      };
      existing.quantitySold += item.quantity;
      existing.revenue = roundMoney(existing.revenue + item.totalPrice);
      topProductMap.set(item.productId, existing);
    }
  }
  const topSellingProducts = Array.from(topProductMap.values())
    .sort((a, b) => b.quantitySold - a.quantitySold)
    .slice(0, 6);

  return {
    metrics: {
      totalSalesToday,
      totalSalesThisMonth,
      totalProducts: activeProducts.length,
      totalCustomers,
      lowStockProducts: lowStockList.length,
      outOfStockProducts: lowStockList.filter((p) => p.quantity <= 0).length,
      totalPurchases,
      totalPurchasesThisMonth,
      totalExpenses,
      totalExpensesThisMonth,
      netProfit,
      netProfitThisMonth,
    },
    charts: {
      dailySales: Array.from(dailyMap.values()),
      monthlyPerformance: Array.from(monthlyMap.values()),
    },
    recentTransactions,
    topSellingProducts,
    lowStockAlerts: lowStockList.slice(0, 8),
    recentCustomerActivity: recentCustomerSales,
  };
}

module.exports = {
  getDashboardSummary,
};
