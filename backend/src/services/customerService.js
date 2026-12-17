const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');
const { roundMoney } = require('../utils/helpers');

async function listCustomers({ search }) {
  const where = {};
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q } },
      { phone: { contains: q } },
      { email: { contains: q } },
    ];
  }

  const customers = await prisma.customer.findMany({
    where,
    include: {
      sales: {
        where: { status: 'COMPLETED' },
        select: { id: true, totalAmount: true, saleDate: true },
      },
    },
    orderBy: { name: 'asc' },
  });

  return customers.map((c) => {
    const totalPurchases = roundMoney(c.sales.reduce((sum, s) => sum + s.totalAmount, 0));
    const lastPurchaseDate = c.sales.length
      ? c.sales.reduce((latest, s) => (s.saleDate > latest ? s.saleDate : latest), c.sales[0].saleDate)
      : null;

    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      address: c.address,
      outstandingBalance: roundMoney(c.outstandingBalance),
      notes: c.notes,
      totalPurchases,
      purchaseCount: c.sales.length,
      lastPurchaseDate,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  });
}

async function getCustomerById(id) {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      sales: {
        orderBy: { saleDate: 'desc' },
        include: {
          items: true,
        },
      },
      payments: {
        orderBy: { paymentDate: 'desc' },
        include: { user: { select: { id: true, name: true } } },
      },
    },
  });

  if (!customer) {
    throw new AppError('Customer not found.', 404);
  }

  const completedSales = customer.sales.filter((s) => s.status === 'COMPLETED');
  const totalPurchases = roundMoney(completedSales.reduce((sum, s) => sum + s.totalAmount, 0));

  return {
    ...customer,
    outstandingBalance: roundMoney(customer.outstandingBalance),
    totalPurchases,
    purchaseCount: completedSales.length,
  };
}

async function createCustomer(data) {
  const outstandingBalance = data.outstandingBalance !== undefined ? roundMoney(data.outstandingBalance) : 0;
  if (outstandingBalance < 0) {
    throw new AppError('Outstanding balance cannot be negative.', 400);
  }

  return prisma.customer.create({
    data: {
      name: data.name.trim(),
      phone: data.phone.trim(),
      email: data.email && data.email.trim() ? data.email.trim() : null,
      address: data.address && data.address.trim() ? data.address.trim() : null,
      outstandingBalance,
      notes: data.notes && data.notes.trim() ? data.notes.trim() : null,
    },
  });
}

async function updateCustomer(id, data) {
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Customer not found.', 404);
  }

  const updateData = {};
  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.phone !== undefined) updateData.phone = data.phone.trim();
  if (data.email !== undefined) updateData.email = data.email && data.email.trim() ? data.email.trim() : null;
  if (data.address !== undefined) updateData.address = data.address && data.address.trim() ? data.address.trim() : null;
  if (data.notes !== undefined) updateData.notes = data.notes && data.notes.trim() ? data.notes.trim() : null;
  if (data.outstandingBalance !== undefined) {
    const bal = roundMoney(data.outstandingBalance);
    if (bal < 0) throw new AppError('Outstanding balance cannot be negative.', 400);
    updateData.outstandingBalance = bal;
  }

  return prisma.customer.update({
    where: { id },
    data: updateData,
  });
}

async function deleteCustomer(id) {
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Customer not found.', 404);
  }
  await prisma.customer.delete({ where: { id } });
  return { deleted: true };
}

async function recordCustomerPayment(customerId, { amount, paymentMethod, referenceNumber, notes }, userId) {
  const payAmount = roundMoney(amount);
  if (payAmount <= 0) {
    throw new AppError('Payment amount must be greater than zero.', 400);
  }

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      throw new AppError('Customer not found.', 404);
    }
    if (payAmount > roundMoney(customer.outstandingBalance)) {
      throw new AppError(
        `Payment (${payAmount}) exceeds customer outstanding balance (${roundMoney(customer.outstandingBalance)}).`,
        400
      );
    }

    const updatedCustomer = await tx.customer.update({
      where: { id: customerId },
      data: {
        outstandingBalance: roundMoney(customer.outstandingBalance - payAmount),
      },
    });

    const payment = await tx.payment.create({
      data: {
        type: 'CUSTOMER_CREDIT',
        amount: payAmount,
        paymentMethod: (paymentMethod || 'CASH').toUpperCase(),
        referenceNumber: referenceNumber || null,
        notes: notes || 'Customer balance settlement',
        customerId,
        userId,
      },
    });

    return { customer: updatedCustomer, payment };
  });
}

module.exports = {
  listCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  recordCustomerPayment,
};
