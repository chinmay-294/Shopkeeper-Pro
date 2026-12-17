const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');
const { roundMoney, parseDateRange } = require('../utils/helpers');

const VALID_PAYMENT_METHODS = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'];

async function listExpenses({ search, category, paymentMethod, startDate, endDate }) {
  const where = {};
  if (category && category.trim()) where.category = category.trim();
  if (paymentMethod) where.paymentMethod = paymentMethod.toUpperCase();

  const dateRange = parseDateRange(startDate, endDate);
  if (dateRange) where.expenseDate = dateRange;

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { description: { contains: q } },
      { category: { contains: q } },
      { notes: { contains: q } },
    ];
  }

  const expenses = await prisma.expense.findMany({
    where,
    include: { user: { select: { id: true, name: true } } },
    orderBy: { expenseDate: 'desc' },
  });

  const totalAmount = roundMoney(expenses.reduce((sum, e) => sum + e.amount, 0));
  return { expenses, totalAmount };
}

async function createExpense(data, userId) {
  const amount = roundMoney(data.amount);
  if (amount <= 0) {
    throw new AppError('Expense amount must be greater than zero.', 400);
  }

  const method = String(data.paymentMethod || 'CASH').toUpperCase();
  if (!VALID_PAYMENT_METHODS.includes(method)) {
    throw new AppError(`Payment method must be one of: ${VALID_PAYMENT_METHODS.join(', ')}`, 400);
  }

  const expenseDate = data.expenseDate ? new Date(data.expenseDate) : new Date();
  if (Number.isNaN(expenseDate.getTime())) {
    throw new AppError('Invalid expense date.', 400);
  }

  return prisma.expense.create({
    data: {
      category: data.category.trim(),
      description: data.description.trim(),
      amount,
      expenseDate,
      paymentMethod: method,
      notes: data.notes ? data.notes.trim() : null,
      userId,
    },
    include: { user: { select: { id: true, name: true } } },
  });
}

async function updateExpense(id, data) {
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Expense not found.', 404);
  }

  const updateData = {};
  if (data.category !== undefined) updateData.category = data.category.trim();
  if (data.description !== undefined) updateData.description = data.description.trim();
  if (data.amount !== undefined) {
    const amt = roundMoney(data.amount);
    if (amt <= 0) throw new AppError('Expense amount must be greater than zero.', 400);
    updateData.amount = amt;
  }
  if (data.expenseDate !== undefined) {
    const d = new Date(data.expenseDate);
    if (Number.isNaN(d.getTime())) throw new AppError('Invalid expense date.', 400);
    updateData.expenseDate = d;
  }
  if (data.paymentMethod !== undefined) {
    const method = String(data.paymentMethod).toUpperCase();
    if (!VALID_PAYMENT_METHODS.includes(method)) {
      throw new AppError(`Payment method must be one of: ${VALID_PAYMENT_METHODS.join(', ')}`, 400);
    }
    updateData.paymentMethod = method;
  }
  if (data.notes !== undefined) updateData.notes = data.notes ? data.notes.trim() : null;

  return prisma.expense.update({
    where: { id },
    data: updateData,
    include: { user: { select: { id: true, name: true } } },
  });
}

async function deleteExpense(id) {
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Expense not found.', 404);
  }
  await prisma.expense.delete({ where: { id } });
  return { deleted: true };
}

module.exports = {
  listExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
};
