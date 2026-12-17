const env = require('../config/env');
const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');
const { roundMoney, generateDocumentNumber, parseDateRange } = require('../utils/helpers');

const VALID_PAYMENT_METHODS = ['CASH', 'UPI', 'CARD'];

async function listSales({ search, status, paymentMethod, paymentStatus, customerId, startDate, endDate }) {
  const where = {};

  if (status) where.status = status.toUpperCase();
  if (paymentMethod) where.paymentMethod = paymentMethod.toUpperCase();
  if (paymentStatus) where.paymentStatus = paymentStatus.toUpperCase();
  if (customerId) where.customerId = Number(customerId);

  const dateRange = parseDateRange(startDate, endDate);
  if (dateRange) where.saleDate = dateRange;

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { invoiceNumber: { contains: q } },
      { customer: { name: { contains: q } } },
      { customer: { phone: { contains: q } } },
    ];
  }

  return prisma.sale.findMany({
    where,
    include: {
      customer: { select: { id: true, name: true, phone: true } },
      user: { select: { id: true, name: true } },
      items: {
        include: {
          product: { select: { id: true, productCode: true, unit: true } },
        },
      },
    },
    orderBy: { saleDate: 'desc' },
  });
}

async function getSaleById(id) {
  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      customer: true,
      user: { select: { id: true, name: true, email: true, role: true } },
      items: {
        include: {
          product: { select: { id: true, productCode: true, barcode: true, unit: true } },
        },
      },
      payments: {
        orderBy: { paymentDate: 'desc' },
      },
    },
  });

  if (!sale) {
    throw new AppError('Sale invoice not found.', 404);
  }

  return {
    ...sale,
    store: env.store,
  };
}

async function createSale(data, userId) {
  const { items, customerId, discountPercent = 0, discountAmount, taxRate = 0, paidAmount, paymentMethod = 'CASH', notes, saleDate } = data;

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('At least one product item is required to create a sale.', 400);
  }

  const normalizedMethod = String(paymentMethod).toUpperCase();
  if (!VALID_PAYMENT_METHODS.includes(normalizedMethod)) {
    throw new AppError(`Payment method must be one of: ${VALID_PAYMENT_METHODS.join(', ')}`, 400);
  }

  // Merge duplicate product lines so stock validation checks cumulative demand
  const mergedMap = new Map();
  for (const item of items) {
    const productId = Number(item.productId);
    const qty = Number(item.quantity);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError('Each item must specify a valid productId.', 400);
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new AppError('Item quantity must be a positive integer.', 400);
    }
    const existing = mergedMap.get(productId);
    if (existing) {
      existing.quantity += qty;
    } else {
      mergedMap.set(productId, {
        productId,
        quantity: qty,
        unitPrice: item.unitPrice !== undefined ? roundMoney(item.unitPrice) : null,
      });
    }
  }
  const normalizedItems = Array.from(mergedMap.values());

  const parsedTaxRate = Number(taxRate) || 0;
  const parsedDiscountPct = Number(discountPercent) || 0;
  if (parsedTaxRate < 0 || parsedTaxRate > 100) {
    throw new AppError('Tax rate must be between 0 and 100.', 400);
  }
  if (parsedDiscountPct < 0 || parsedDiscountPct > 100) {
    throw new AppError('Discount percentage must be between 0 and 100.', 400);
  }

  return prisma.$transaction(async (tx) => {
    let customer = null;
    if (customerId) {
      customer = await tx.customer.findUnique({ where: { id: Number(customerId) } });
      if (!customer) {
        throw new AppError('Selected customer does not exist.', 400);
      }
    }

    const productIds = normalizedItems.map((i) => i.productId);
    const products = await tx.product.findMany({
      where: { id: { in: productIds } },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    let subtotal = 0;
    const preparedItems = [];

    for (const item of normalizedItems) {
      const product = productMap.get(item.productId);
      if (!product || !product.isActive) {
        throw new AppError(`Product ID ${item.productId} is unavailable.`, 400);
      }
      if (product.quantity < item.quantity) {
        throw new AppError(
          `Insufficient stock for "${product.name}". Available: ${product.quantity}, Requested: ${item.quantity}.`,
          400
        );
      }

      const unitPrice = item.unitPrice !== null && item.unitPrice >= 0 ? item.unitPrice : roundMoney(product.sellingPrice);
      const lineTotal = roundMoney(unitPrice * item.quantity);
      subtotal = roundMoney(subtotal + lineTotal);

      preparedItems.push({
        product,
        quantity: item.quantity,
        unitPrice,
        costPrice: roundMoney(product.purchasePrice),
        lineTotal,
      });
    }

    let computedDiscount = 0;
    if (discountAmount !== undefined && discountAmount !== null && discountAmount !== '') {
      computedDiscount = roundMoney(discountAmount);
    } else if (parsedDiscountPct > 0) {
      computedDiscount = roundMoney((subtotal * parsedDiscountPct) / 100);
    }

    if (computedDiscount < 0 || computedDiscount > subtotal) {
      throw new AppError('Discount cannot be negative or exceed the subtotal.', 400);
    }

    const taxableAmount = roundMoney(subtotal - computedDiscount);
    const taxAmount = roundMoney((taxableAmount * parsedTaxRate) / 100);
    const totalAmount = roundMoney(taxableAmount + taxAmount);

    const finalPaid = paidAmount !== undefined && paidAmount !== null && paidAmount !== ''
      ? roundMoney(paidAmount)
      : totalAmount;

    if (finalPaid < 0 || finalPaid > totalAmount) {
      throw new AppError('Paid amount must be between 0 and total amount.', 400);
    }

    const unpaid = roundMoney(totalAmount - finalPaid);
    if (unpaid > 0 && !customer) {
      throw new AppError('Walk-in sales must be paid in full. Select a customer to record a credit/partial balance.', 400);
    }

    let paymentStatus = 'PAID';
    if (finalPaid === 0 && totalAmount > 0) {
      paymentStatus = 'UNPAID';
    } else if (unpaid > 0) {
      paymentStatus = 'PARTIAL';
    }

    const effectiveDiscountPercent = subtotal > 0 ? roundMoney((computedDiscount / subtotal) * 100) : 0;

    // Atomically decrement product stock with concurrency guard
    for (const item of preparedItems) {
      const updatedCount = await tx.product.updateMany({
        where: {
          id: item.product.id,
          quantity: { gte: item.quantity },
        },
        data: {
          quantity: { decrement: item.quantity },
        },
      });
      if (updatedCount.count === 0) {
        throw new AppError(`Insufficient stock for "${item.product.name}" during checkout.`, 409);
      }
    }

    const invoiceNumber = generateDocumentNumber('INV');
    const createdSale = await tx.sale.create({
      data: {
        invoiceNumber,
        customerId: customer ? customer.id : null,
        userId,
        subtotal,
        discountPercent: effectiveDiscountPercent,
        discountAmount: computedDiscount,
        taxRate: parsedTaxRate,
        taxAmount,
        totalAmount,
        paidAmount: finalPaid,
        paymentMethod: normalizedMethod,
        paymentStatus,
        status: 'COMPLETED',
        notes: notes ? notes.trim() : null,
        saleDate: saleDate ? new Date(saleDate) : new Date(),
        items: {
          create: preparedItems.map((item) => ({
            productId: item.product.id,
            productName: item.product.name,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            costPrice: item.costPrice,
            taxAmount: roundMoney(taxableAmount > 0 ? (item.lineTotal / subtotal) * taxAmount : 0),
            totalPrice: item.lineTotal,
          })),
        },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        user: { select: { id: true, name: true } },
        items: true,
      },
    });

    // Record stock movements
    for (const item of preparedItems) {
      await tx.stockMovement.create({
        data: {
          productId: item.product.id,
          userId,
          type: 'SALE',
          quantityChange: -item.quantity,
          previousStock: item.product.quantity,
          newStock: item.product.quantity - item.quantity,
          referenceType: 'SALE',
          referenceId: createdSale.id,
          reason: `Sale ${invoiceNumber}`,
        },
      });
    }

    // Record payment if paidAmount > 0
    if (finalPaid > 0) {
      await tx.payment.create({
        data: {
          type: 'SALE_PAYMENT',
          amount: finalPaid,
          paymentMethod: normalizedMethod,
          notes: `Payment for invoice ${invoiceNumber}`,
          saleId: createdSale.id,
          customerId: customer ? customer.id : null,
          userId,
        },
      });
    }

    // Add unpaid amount to customer's outstanding balance
    if (unpaid > 0 && customer) {
      await tx.customer.update({
        where: { id: customer.id },
        data: {
          outstandingBalance: roundMoney(customer.outstandingBalance + unpaid),
        },
      });
    }

    return {
      ...createdSale,
      store: env.store,
    };
  });
}

async function cancelOrReturnSale(saleId, { action, reason }, userId) {
  const targetStatus = String(action || 'RETURNED').toUpperCase();
  if (!['RETURNED', 'CANCELLED'].includes(targetStatus)) {
    throw new AppError('Action must be either RETURNED or CANCELLED.', 400);
  }

  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({
      where: { id: saleId },
      include: {
        items: true,
        customer: true,
      },
    });

    if (!sale) {
      throw new AppError('Sale not found.', 404);
    }

    if (sale.status !== 'COMPLETED') {
      throw new AppError(`Sale ${sale.invoiceNumber} is already ${sale.status.toLowerCase()}.`, 400);
    }

    // Restore product quantities & log stock movements
    for (const item of sale.items) {
      const product = await tx.product.findUnique({ where: { id: item.productId } });
      if (!product) continue;

      const newStock = product.quantity + item.quantity;
      await tx.product.update({
        where: { id: product.id },
        data: { quantity: newStock },
      });

      await tx.stockMovement.create({
        data: {
          productId: product.id,
          userId,
          type: targetStatus === 'RETURNED' ? 'RETURN' : 'CANCEL_RESTORE',
          quantityChange: item.quantity,
          previousStock: product.quantity,
          newStock,
          referenceType: 'SALE',
          referenceId: sale.id,
          reason: reason
            ? `${targetStatus === 'RETURNED' ? 'Sales return' : 'Sale cancelled'} (${sale.invoiceNumber}): ${reason}`
            : `${targetStatus === 'RETURNED' ? 'Sales return' : 'Sale cancelled'} (${sale.invoiceNumber})`,
        },
      });
    }

    // Refund paid amount in Payment ledger
    if (sale.paidAmount > 0) {
      await tx.payment.create({
        data: {
          type: 'REFUND',
          amount: roundMoney(sale.paidAmount),
          paymentMethod: sale.paymentMethod,
          notes: `Refund for ${targetStatus.toLowerCase()} invoice ${sale.invoiceNumber}`,
          saleId: sale.id,
          customerId: sale.customerId,
          userId,
        },
      });
    }

    // Reverse any unpaid balance added to customer
    const unpaid = roundMoney(sale.totalAmount - sale.paidAmount);
    if (unpaid > 0 && sale.customerId && sale.customer) {
      await tx.customer.update({
        where: { id: sale.customerId },
        data: {
          outstandingBalance: Math.max(0, roundMoney(sale.customer.outstandingBalance - unpaid)),
        },
      });
    }

    const updatedSale = await tx.sale.update({
      where: { id: sale.id },
      data: {
        status: targetStatus,
        notes: reason ? `${sale.notes ? sale.notes + ' | ' : ''}${targetStatus}: ${reason}` : sale.notes,
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        user: { select: { id: true, name: true } },
        items: true,
      },
    });

    return updatedSale;
  });
}

module.exports = {
  listSales,
  getSaleById,
  createSale,
  cancelOrReturnSale,
};
