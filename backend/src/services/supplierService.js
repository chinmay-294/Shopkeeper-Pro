const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');
const { roundMoney } = require('../utils/helpers');

async function listSuppliers({ search }) {
  const where = {};
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q } },
      { contactPerson: { contains: q } },
      { phone: { contains: q } },
      { email: { contains: q } },
    ];
  }

  const suppliers = await prisma.supplier.findMany({
    where,
    include: {
      purchases: {
        select: { id: true, totalAmount: true, purchaseDate: true },
      },
    },
    orderBy: { name: 'asc' },
  });

  return suppliers.map((s) => {
    const totalPurchases = roundMoney(s.purchases.reduce((sum, p) => sum + p.totalAmount, 0));
    const lastPurchaseDate = s.purchases.length
      ? s.purchases.reduce((latest, p) => (p.purchaseDate > latest ? p.purchaseDate : latest), s.purchases[0].purchaseDate)
      : null;

    return {
      id: s.id,
      name: s.name,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      address: s.address,
      outstandingPayment: roundMoney(s.outstandingPayment),
      notes: s.notes,
      totalPurchases,
      purchaseCount: s.purchases.length,
      lastPurchaseDate,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    };
  });
}

async function getSupplierById(id) {
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: {
      purchases: {
        orderBy: { purchaseDate: 'desc' },
        include: { items: true },
      },
      payments: {
        orderBy: { paymentDate: 'desc' },
        include: { user: { select: { id: true, name: true } } },
      },
    },
  });

  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }

  const totalPurchases = roundMoney(supplier.purchases.reduce((sum, p) => sum + p.totalAmount, 0));

  return {
    ...supplier,
    outstandingPayment: roundMoney(supplier.outstandingPayment),
    totalPurchases,
    purchaseCount: supplier.purchases.length,
  };
}

async function createSupplier(data) {
  const outstandingPayment = data.outstandingPayment !== undefined ? roundMoney(data.outstandingPayment) : 0;
  if (outstandingPayment < 0) {
    throw new AppError('Outstanding payment cannot be negative.', 400);
  }

  return prisma.supplier.create({
    data: {
      name: data.name.trim(),
      contactPerson: data.contactPerson && data.contactPerson.trim() ? data.contactPerson.trim() : null,
      phone: data.phone.trim(),
      email: data.email && data.email.trim() ? data.email.trim() : null,
      address: data.address && data.address.trim() ? data.address.trim() : null,
      outstandingPayment,
      notes: data.notes && data.notes.trim() ? data.notes.trim() : null,
    },
  });
}

async function updateSupplier(id, data) {
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Supplier not found.', 404);
  }

  const updateData = {};
  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.contactPerson !== undefined) {
    updateData.contactPerson = data.contactPerson && data.contactPerson.trim() ? data.contactPerson.trim() : null;
  }
  if (data.phone !== undefined) updateData.phone = data.phone.trim();
  if (data.email !== undefined) updateData.email = data.email && data.email.trim() ? data.email.trim() : null;
  if (data.address !== undefined) updateData.address = data.address && data.address.trim() ? data.address.trim() : null;
  if (data.notes !== undefined) updateData.notes = data.notes && data.notes.trim() ? data.notes.trim() : null;
  if (data.outstandingPayment !== undefined) {
    const bal = roundMoney(data.outstandingPayment);
    if (bal < 0) throw new AppError('Outstanding payment cannot be negative.', 400);
    updateData.outstandingPayment = bal;
  }

  return prisma.supplier.update({
    where: { id },
    data: updateData,
  });
}

async function deleteSupplier(id) {
  const existing = await prisma.supplier.findUnique({
    where: { id },
    include: { _count: { select: { purchases: true } } },
  });
  if (!existing) {
    throw new AppError('Supplier not found.', 404);
  }
  if (existing._count.purchases > 0) {
    throw new AppError(
      `Cannot delete supplier "${existing.name}" because ${existing._count.purchases} purchase record(s) exist.`,
      409
    );
  }
  await prisma.supplier.delete({ where: { id } });
  return { deleted: true };
}

async function recordSupplierPayment(supplierId, { amount, paymentMethod, referenceNumber, notes }, userId) {
  const payAmount = roundMoney(amount);
  if (payAmount <= 0) {
    throw new AppError('Payment amount must be greater than zero.', 400);
  }

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) {
      throw new AppError('Supplier not found.', 404);
    }
    if (payAmount > roundMoney(supplier.outstandingPayment)) {
      throw new AppError(
        `Payment (${payAmount}) exceeds outstanding payment (${roundMoney(supplier.outstandingPayment)}).`,
        400
      );
    }

    const updatedSupplier = await tx.supplier.update({
      where: { id: supplierId },
      data: {
        outstandingPayment: roundMoney(supplier.outstandingPayment - payAmount),
      },
    });

    const payment = await tx.payment.create({
      data: {
        type: 'SUPPLIER_PAYMENT',
        amount: payAmount,
        paymentMethod: (paymentMethod || 'CASH').toUpperCase(),
        referenceNumber: referenceNumber || null,
        notes: notes || 'Supplier due settlement',
        supplierId,
        userId,
      },
    });

    return { supplier: updatedSupplier, payment };
  });
}

module.exports = {
  listSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  recordSupplierPayment,
};
