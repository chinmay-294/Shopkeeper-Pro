const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');

async function listCategories() {
  return prisma.category.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: { products: { where: { isActive: true } } },
      },
    },
  });
}

async function createCategory({ name, description }) {
  return prisma.category.create({
    data: {
      name: name.trim(),
      description: description ? description.trim() : null,
    },
  });
}

async function updateCategory(id, { name, description }) {
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Category not found.', 404);
  }

  return prisma.category.update({
    where: { id },
    data: {
      name: name !== undefined ? name.trim() : existing.name,
      description: description !== undefined ? (description ? description.trim() : null) : existing.description,
    },
  });
}

async function deleteCategory(id) {
  const existing = await prisma.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true } } },
  });
  if (!existing) {
    throw new AppError('Category not found.', 404);
  }
  if (existing._count.products > 0) {
    throw new AppError(
      `Cannot delete category "${existing.name}" because ${existing._count.products} product(s) are assigned to it.`,
      409
    );
  }
  await prisma.category.delete({ where: { id } });
  return { deleted: true };
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
