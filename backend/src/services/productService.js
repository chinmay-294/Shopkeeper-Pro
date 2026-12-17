const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');
const { roundMoney } = require('../utils/helpers');

function annotateProduct(product) {
  let stockStatus = 'IN_STOCK';
  if (product.quantity <= 0) {
    stockStatus = 'OUT_OF_STOCK';
  } else if (product.quantity <= product.minStockLevel) {
    stockStatus = 'LOW_STOCK';
  }

  const now = new Date();
  const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const isExpired = product.expiryDate ? new Date(product.expiryDate) < now : false;
  const isExpiringSoon = product.expiryDate
    ? !isExpired && new Date(product.expiryDate) <= thirtyDaysOut
    : false;

  return {
    ...product,
    stockStatus,
    isExpired,
    isExpiringSoon,
  };
}

async function listProducts({ search, categoryId, stockStatus, includeInactive }) {
  const where = {};

  if (includeInactive !== 'true') {
    where.isActive = true;
  }

  if (categoryId) {
    where.categoryId = Number(categoryId);
  }

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q } },
      { productCode: { contains: q } },
      { barcode: { contains: q } },
      { description: { contains: q } },
    ];
  }

  const products = await prisma.product.findMany({
    where,
    include: {
      category: { select: { id: true, name: true } },
    },
    orderBy: [{ name: 'asc' }],
  });

  let annotated = products.map(annotateProduct);

  if (stockStatus) {
    const statusUpper = stockStatus.toUpperCase();
    if (statusUpper === 'LOW_STOCK' || statusUpper === 'LOW') {
      annotated = annotated.filter((p) => p.quantity > 0 && p.quantity <= p.minStockLevel);
    } else if (statusUpper === 'OUT_OF_STOCK' || statusUpper === 'OUT') {
      annotated = annotated.filter((p) => p.quantity <= 0);
    } else if (statusUpper === 'ALERT') {
      annotated = annotated.filter((p) => p.quantity <= p.minStockLevel);
    } else if (statusUpper === 'IN_STOCK') {
      annotated = annotated.filter((p) => p.quantity > p.minStockLevel);
    } else if (statusUpper === 'EXPIRING') {
      annotated = annotated.filter((p) => p.isExpired || p.isExpiringSoon);
    }
  }

  return annotated;
}

async function getProductById(id) {
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true } },
      stockMovements: {
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: { user: { select: { id: true, name: true } } },
      },
    },
  });

  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  return annotateProduct(product);
}

async function lookupProductByCode(code) {
  const q = code.trim();
  const product = await prisma.product.findFirst({
    where: {
      isActive: true,
      OR: [{ barcode: q }, { productCode: q }],
    },
    include: { category: { select: { id: true, name: true } } },
  });

  if (!product) {
    throw new AppError(`No active product found with code or barcode "${q}".`, 404);
  }

  return annotateProduct(product);
}

async function createProduct(data, userId) {
  const categoryId = Number(data.categoryId);
  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    throw new AppError('Selected category does not exist.', 400);
  }

  const purchasePrice = roundMoney(data.purchasePrice);
  const sellingPrice = roundMoney(data.sellingPrice);
  const quantity = Number.isInteger(Number(data.quantity)) ? Number(data.quantity) : 0;
  const minStockLevel = Number.isInteger(Number(data.minStockLevel)) ? Number(data.minStockLevel) : 5;

  if (purchasePrice < 0 || sellingPrice < 0 || quantity < 0 || minStockLevel < 0) {
    throw new AppError('Prices and stock quantities must be non-negative.', 400);
  }

  const barcode = data.barcode && data.barcode.trim() !== '' ? data.barcode.trim() : null;
  const expiryDate = data.expiryDate ? new Date(data.expiryDate) : null;
  if (expiryDate && Number.isNaN(expiryDate.getTime())) {
    throw new AppError('Invalid expiry date.', 400);
  }

  const created = await prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        name: data.name.trim(),
        description: data.description ? data.description.trim() : null,
        productCode: data.productCode.trim(),
        barcode,
        categoryId,
        purchasePrice,
        sellingPrice,
        quantity,
        minStockLevel,
        unit: data.unit ? data.unit.trim() : 'pcs',
        expiryDate,
        isActive: true,
      },
      include: { category: { select: { id: true, name: true } } },
    });

    if (quantity > 0) {
      await tx.stockMovement.create({
        data: {
          productId: product.id,
          userId,
          type: 'INITIAL',
          quantityChange: quantity,
          previousStock: 0,
          newStock: quantity,
          referenceType: 'ADJUSTMENT',
          reason: 'Initial stock on product creation',
        },
      });
    }

    return product;
  });

  return annotateProduct(created);
}

async function updateProduct(id, data, userId) {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Product not found.', 404);
  }

  const updateData = {};

  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.description !== undefined) {
    updateData.description = data.description ? data.description.trim() : null;
  }
  if (data.productCode !== undefined) updateData.productCode = data.productCode.trim();
  if (data.barcode !== undefined) {
    updateData.barcode = data.barcode && data.barcode.trim() !== '' ? data.barcode.trim() : null;
  }
  if (data.categoryId !== undefined) {
    const categoryId = Number(data.categoryId);
    const cat = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!cat) throw new AppError('Selected category does not exist.', 400);
    updateData.categoryId = categoryId;
  }
  if (data.purchasePrice !== undefined) {
    const p = roundMoney(data.purchasePrice);
    if (p < 0) throw new AppError('Purchase price cannot be negative.', 400);
    updateData.purchasePrice = p;
  }
  if (data.sellingPrice !== undefined) {
    const s = roundMoney(data.sellingPrice);
    if (s < 0) throw new AppError('Selling price cannot be negative.', 400);
    updateData.sellingPrice = s;
  }
  if (data.minStockLevel !== undefined) {
    const min = Number(data.minStockLevel);
    if (!Number.isInteger(min) || min < 0) {
      throw new AppError('Minimum stock level must be a non-negative integer.', 400);
    }
    updateData.minStockLevel = min;
  }
  if (data.unit !== undefined) updateData.unit = data.unit.trim() || 'pcs';
  if (data.expiryDate !== undefined) {
    if (!data.expiryDate) {
      updateData.expiryDate = null;
    } else {
      const parsed = new Date(data.expiryDate);
      if (Number.isNaN(parsed.getTime())) throw new AppError('Invalid expiry date.', 400);
      updateData.expiryDate = parsed;
    }
  }
  if (data.isActive !== undefined) updateData.isActive = Boolean(data.isActive);

  // If quantity is explicitly modified during edit, record a stock movement atomically
  const updated = await prisma.$transaction(async (tx) => {
    let quantityDelta = 0;
    if (data.quantity !== undefined) {
      const nextQty = Number(data.quantity);
      if (!Number.isInteger(nextQty) || nextQty < 0) {
        throw new AppError('Quantity must be a non-negative integer.', 400);
      }
      quantityDelta = nextQty - existing.quantity;
      updateData.quantity = nextQty;
    }

    const product = await tx.product.update({
      where: { id },
      data: updateData,
      include: { category: { select: { id: true, name: true } } },
    });

    if (quantityDelta !== 0) {
      await tx.stockMovement.create({
        data: {
          productId: product.id,
          userId,
          type: quantityDelta > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
          quantityChange: quantityDelta,
          previousStock: existing.quantity,
          newStock: product.quantity,
          referenceType: 'ADJUSTMENT',
          reason: 'Updated from product edit form',
        },
      });
    }

    return product;
  });

  return annotateProduct(updated);
}

async function deleteProduct(id) {
  const existing = await prisma.product.findUnique({
    where: { id },
    include: {
      _count: {
        select: { saleItems: true, purchaseItems: true },
      },
    },
  });

  if (!existing) {
    throw new AppError('Product not found.', 404);
  }

  if (existing._count.saleItems > 0 || existing._count.purchaseItems > 0) {
    await prisma.product.update({
      where: { id },
      data: { isActive: false },
    });
    return {
      archived: true,
      message: 'Product archived to preserve existing sales and purchase history.',
    };
  }

  await prisma.product.delete({ where: { id } });
  return {
    deleted: true,
    message: 'Product deleted permanently.',
  };
}

module.exports = {
  listProducts,
  getProductById,
  lookupProductByCode,
  createProduct,
  updateProduct,
  deleteProduct,
};
