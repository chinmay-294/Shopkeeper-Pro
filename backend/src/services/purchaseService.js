const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');
const { roundMoney, generateDocumentNumber, parseDateRange } = require('../utils/helpers');

async function listPurchases({ search, supplierId, paymentStatus, startDate, endDate }) {
  const where = {};
  if (supplierId) where.supplierId = Number(supplierId);
  if (paymentStatus) where.paymentStatus = paymentStatus.toUpperCase();

  const dateRange = parseDateRange(startDate, endDate);
  if (dateRange) where.purchaseDate = dateRange;

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { purchaseNumber: { contains: q } },
      { supplier: { name: { contains: q } } },
    ];
  }

  return prisma.purchase.findMany({
    where,
    include: {
      supplier: { select: { id: true, name: true, phone: true } },
      user: { select: { id: true, name: true } },
      items: {
        include: {
          product: { select: { id: true, productCode: true, unit: true } },
        },
      },
    },
    orderBy: { purchaseDate: 'desc' },
  });
}

async function getPurchaseById(id) {
  const purchase = await prisma.purchase.findUnique({
    where: { id },
    include: {
      supplier: true,
      user: { select: { id: true, name: true } },
      items: {
        include: {
          product: { select: { id: true, productCode: true, unit: true } },
        },
      },
      payments: { orderBy: { paymentDate: 'desc' } },
    },
  });

  if (!purchase) {
    throw new AppError('Purchase record not found.', 404);
  }
  return purchase;
}

async function createPurchase(data, userId) {
  const { supplierId, items, paidAmount, paymentMethod = 'CASH', notes, purchaseDate } = data;

  if (!supplierId) {
    throw new AppError('Supplier is required.', 400);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('At least one product item is required for a purchase.', 400);
  }

  const normalizedItems = items.map((item) => {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);
    const unitCost = roundMoney(item.unitCost);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError('Each purchase item must have a valid product.', 400);
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError('Purchase quantity must be a positive integer.', 400);
    }
    if (unitCost < 0) {
      throw new AppError('Purchase unit cost cannot be negative.', 400);
    }
    return { productId, quantity, unitCost, totalCost: roundMoney(quantity * unitCost) };
  });

  const totalAmount = roundMoney(normalizedItems.reduce((sum, item) => sum + item.totalCost, 0));
  const finalPaid = paidAmount !== undefined && paidAmount !== null && paidAmount !== ''
    ? roundMoney(paidAmount)
    : totalAmount;

  if (finalPaid < 0 || finalPaid > totalAmount) {
    throw new AppError('Paid amount must be between 0 and total purchase amount.', 400);
  }

  let paymentStatus = 'PAID';
  if (finalPaid === 0 && totalAmount > 0) {
    paymentStatus = 'PENDING';
  } else if (finalPaid < totalAmount) {
    paymentStatus = 'PARTIAL';
  }

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: Number(supplierId) } });
    if (!supplier) {
      throw new AppError('Selected supplier does not exist.', 400);
    }

    const productIds = [...new Set(normalizedItems.map((i) => i.productId))];
    const products = await tx.product.findMany({ where: { id: { in: productIds } } });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of normalizedItems) {
      if (!productMap.has(item.productId)) {
        throw new AppError(`Product ID ${item.productId} does not exist.`, 400);
      }
    }

    const purchaseNumber = generateDocumentNumber('PUR');
    const createdPurchase = await tx.purchase.create({
      data: {
        purchaseNumber,
        supplierId: supplier.id,
        userId,
        totalAmount,
        paidAmount: finalPaid,
        paymentStatus,
        notes: notes ? notes.trim() : null,
        purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
        items: {
          create: normalizedItems.map((item) => ({
            productId: item.productId,
            productName: productMap.get(item.productId).name,
            quantity: item.quantity,
            unitCost: item.unitCost,
            totalCost: item.totalCost,
          })),
        },
      },
      include: {
        supplier: { select: { id: true, name: true, phone: true } },
        user: { select: { id: true, name: true } },
        items: true,
      },
    });

    // Update stock and log movement for each item (supporting same product appearing once or multiple times)
    for (const item of normalizedItems) {
      const currentProduct = await tx.product.findUnique({ where: { id: item.productId } });
      const newStock = currentProduct.quantity + item.quantity;

      await tx.product.update({
        where: { id: item.productId },
        data: {
          quantity: newStock,
          purchasePrice: item.unitCost > 0 ? item.unitCost : currentProduct.purchasePrice,
          isActive: true,
        },
      });

      await tx.stockMovement.create({
        data: {
          productId: item.productId,
          userId,
          type: 'PURCHASE',
          quantityChange: item.quantity,
          previousStock: currentProduct.quantity,
          newStock,
          referenceType: 'PURCHASE',
          referenceId: createdPurchase.id,
          reason: `Purchase ${purchaseNumber} from ${supplier.name}`,
        },
      });
    }

    if (finalPaid > 0) {
      await tx.payment.create({
        data: {
          type: 'PURCHASE_PAYMENT',
          amount: finalPaid,
          paymentMethod: String(paymentMethod).toUpperCase(),
          notes: `Payment for purchase ${purchaseNumber}`,
          purchaseId: createdPurchase.id,
          supplierId: supplier.id,
          userId,
        },
      });
    }

    const unpaid = roundMoney(totalAmount - finalPaid);
    if (unpaid > 0) {
      await tx.supplier.update({
        where: { id: supplier.id },
        data: {
          outstandingPayment: roundMoney(supplier.outstandingPayment + unpaid),
        },
      });
    }

    return createdPurchase;
  });
}

async function recordPurchasePayment(purchaseId, { amount, paymentMethod = 'CASH', notes }, userId) {
  const payAmount = roundMoney(amount);
  if (payAmount <= 0) {
    throw new AppError('Payment amount must be greater than zero.', 400);
  }

  return prisma.$transaction(async (tx) => {
    const purchase = await tx.purchase.findUnique({
      where: { id: purchaseId },
      include: { supplier: true },
    });
    if (!purchase) {
      throw new AppError('Purchase record not found.', 404);
    }

    const remaining = roundMoney(purchase.totalAmount - purchase.paidAmount);
    if (payAmount > remaining) {
      throw new AppError(`Payment (${payAmount}) exceeds remaining due (${remaining}).`, 400);
    }

    const nextPaid = roundMoney(purchase.paidAmount + payAmount);
    const nextStatus = nextPaid >= purchase.totalAmount ? 'PAID' : 'PARTIAL';

    const updatedPurchase = await tx.purchase.update({
      where: { id: purchaseId },
      data: {
        paidAmount: nextPaid,
        paymentStatus: nextStatus,
      },
      include: { supplier: { select: { id: true, name: true } } },
    });

    await tx.supplier.update({
      where: { id: purchase.supplierId },
      data: {
        outstandingPayment: Math.max(0, roundMoney(purchase.supplier.outstandingPayment - payAmount)),
      },
    });

    await tx.payment.create({
      data: {
        type: 'SUPPLIER_PAYMENT',
        amount: payAmount,
        paymentMethod: String(paymentMethod).toUpperCase(),
        notes: notes || `Settlement for purchase ${purchase.purchaseNumber}`,
        purchaseId: purchase.id,
        supplierId: purchase.supplierId,
        userId,
      },
    });

    return updatedPurchase;
  });
}

module.exports = {
  listPurchases,
  getPurchaseById,
  createPurchase,
  recordPurchasePayment,
};
