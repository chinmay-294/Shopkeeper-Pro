const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');
const { roundMoney, parseDateRange } = require('../utils/helpers');

async function getInventoryOverview({ search, categoryId, status }) {
  const where = { isActive: true };
  if (categoryId) where.categoryId = Number(categoryId);
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q } },
      { productCode: { contains: q } },
      { barcode: { contains: q } },
    ];
  }

  const [products, purchasedAgg, soldAgg] = await Promise.all([
    prisma.product.findMany({
      where,
      include: { category: { select: { id: true, name: true } } },
      orderBy: [{ quantity: 'asc' }, { name: 'asc' }],
    }),
    prisma.purchaseItem.groupBy({
      by: ['productId'],
      _sum: { quantity: true },
    }),
    prisma.saleItem.groupBy({
      by: ['productId'],
      where: { sale: { status: 'COMPLETED' } },
      _sum: { quantity: true },
    }),
  ]);

  const purchasedMap = new Map(purchasedAgg.map((r) => [r.productId, r._sum.quantity || 0]));
  const soldMap = new Map(soldAgg.map((r) => [r.productId, r._sum.quantity || 0]));

  const now = new Date();
  const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  let totalUnits = 0;
  let totalStockValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let expiringSoonCount = 0;

  const enriched = products.map((p) => {
    let stockStatus = 'IN_STOCK';
    if (p.quantity <= 0) {
      stockStatus = 'OUT_OF_STOCK';
      outOfStockCount += 1;
    } else if (p.quantity <= p.minStockLevel) {
      stockStatus = 'LOW_STOCK';
      lowStockCount += 1;
    }

    const isExpiringSoon = p.expiryDate ? new Date(p.expiryDate) <= thirtyDaysOut : false;
    if (isExpiringSoon) expiringSoonCount += 1;

    totalUnits += p.quantity;
    totalStockValue = roundMoney(totalStockValue + p.quantity * p.purchasePrice);

    return {
      ...p,
      stockStatus,
      isExpiringSoon,
      stockValue: roundMoney(p.quantity * p.purchasePrice),
      totalPurchased: purchasedMap.get(p.id) || 0,
      totalSold: soldMap.get(p.id) || 0,
    };
  });

  let filtered = enriched;
  if (status) {
    const s = status.toUpperCase();
    if (s === 'LOW_STOCK') filtered = enriched.filter((p) => p.stockStatus === 'LOW_STOCK');
    else if (s === 'OUT_OF_STOCK') filtered = enriched.filter((p) => p.stockStatus === 'OUT_OF_STOCK');
    else if (s === 'ALERT') filtered = enriched.filter((p) => p.stockStatus !== 'IN_STOCK');
    else if (s === 'IN_STOCK') filtered = enriched.filter((p) => p.stockStatus === 'IN_STOCK');
  }

  return {
    summary: {
      totalProducts: enriched.length,
      totalUnits,
      totalStockValue,
      lowStockCount,
      outOfStockCount,
      expiringSoonCount,
    },
    products: filtered,
  };
}

async function adjustStock({ productId, type, quantity, reason }, userId) {
  const pid = Number(productId);
  const qty = Number(quantity);
  const normalizedType = String(type || '').toUpperCase();

  if (!['ADJUSTMENT_IN', 'ADJUSTMENT_OUT'].includes(normalizedType)) {
    throw new AppError('Adjustment type must be ADJUSTMENT_IN or ADJUSTMENT_OUT.', 400);
  }
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new AppError('Adjustment quantity must be a positive integer.', 400);
  }
  if (!reason || !reason.trim()) {
    throw new AppError('Please provide a reason for the stock adjustment.', 400);
  }

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: pid } });
    if (!product) {
      throw new AppError('Product not found.', 404);
    }

    const delta = normalizedType === 'ADJUSTMENT_IN' ? qty : -qty;
    const newStock = product.quantity + delta;
    if (newStock < 0) {
      throw new AppError(
        `Cannot reduce stock below zero. Current stock for "${product.name}" is ${product.quantity}.`,
        400
      );
    }

    const updated = await tx.product.update({
      where: { id: pid },
      data: { quantity: newStock },
      include: { category: { select: { id: true, name: true } } },
    });

    const movement = await tx.stockMovement.create({
      data: {
        productId: pid,
        userId,
        type: normalizedType,
        quantityChange: delta,
        previousStock: product.quantity,
        newStock,
        referenceType: 'ADJUSTMENT',
        reason: reason.trim(),
      },
      include: {
        product: { select: { id: true, name: true, productCode: true } },
        user: { select: { id: true, name: true } },
      },
    });

    return { product: updated, movement };
  });
}

async function getStockMovements({ productId, type, startDate, endDate, limit = 100 }) {
  const where = {};
  if (productId) where.productId = Number(productId);
  if (type) where.type = type.toUpperCase();

  const dateRange = parseDateRange(startDate, endDate);
  if (dateRange) where.createdAt = dateRange;

  return prisma.stockMovement.findMany({
    where,
    include: {
      product: { select: { id: true, name: true, productCode: true, unit: true } },
      user: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: Math.min(Number(limit) || 100, 500),
  });
}

module.exports = {
  getInventoryOverview,
  adjustStock,
  getStockMovements,
};
