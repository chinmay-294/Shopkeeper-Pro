const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const env = require('../src/config/env');

const DEFAULT_CATEGORIES = [
  { name: 'Groceries', description: 'Staples, grains, pulses, oils, and spices' },
  { name: 'Beverages', description: 'Tea, coffee, soft drinks, and juices' },
  { name: 'Dairy & Bakery', description: 'Milk, butter, cheese, bread, and baked goods' },
  { name: 'Snacks & Confectionery', description: 'Biscuits, chips, chocolates, and sweets' },
  { name: 'Personal Care', description: 'Soaps, shampoos, cosmetics, and hygiene' },
  { name: 'Household Supplies', description: 'Detergents, cleaners, and paper products' },
  { name: 'Stationery', description: 'Notebooks, pens, and office supplies' },
  { name: 'Electronics & Accessories', description: 'Batteries, cables, bulbs, and small gadgets' },
];

async function seedAdminUser(prisma) {
  const existingAdmin = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
  });

  if (existingAdmin) {
    return existingAdmin;
  }

  const email = env.seedAdminEmail.trim().toLowerCase();
  const password = env.seedAdminPassword;

  if (!email || !password) {
    console.warn(
      '[Seed] No ADMIN user exists and SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD are not configured. Skipping automatic admin creation; use /api/auth/register or configure .env.'
    );
    return null;
  }

  if (password.length < 8) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const admin = await prisma.user.create({
    data: {
      name: env.seedAdminName,
      email,
      passwordHash,
      role: 'ADMIN',
      isActive: true,
    },
  });

  console.log(`[Seed] Created initial administrator account: ${admin.email}`);
  return admin;
}

async function seedCategories(prisma) {
  if (!env.seedDefaultCategories) return;

  const existingCount = await prisma.category.count();
  if (existingCount > 0) return;

  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { name: cat.name },
      update: {},
      create: cat,
    });
  }

  console.log(`[Seed] Seeded ${DEFAULT_CATEGORIES.length} default product categories.`);
}

async function seedSampleDataset(prisma, adminUser) {
  if (!env.seedSampleData || !adminUser) return;

  const productCount = await prisma.product.count();
  if (productCount > 0) return;

  const categories = await prisma.category.findMany();
  const catMap = Object.fromEntries(categories.map((c) => [c.name, c.id]));

  const sampleProducts = [
    {
      name: 'Basmati Rice (5 kg)',
      description: 'Aged premium long-grain basmati rice',
      productCode: 'GRC-001',
      barcode: '8901001000011',
      categoryId: catMap['Groceries'] || categories[0].id,
      purchasePrice: 410,
      sellingPrice: 495,
      quantity: 35,
      minStockLevel: 10,
      unit: 'bag',
    },
    {
      name: 'Cold Pressed Mustard Oil (1 L)',
      description: 'Pure kachi ghani mustard oil bottle',
      productCode: 'GRC-002',
      barcode: '8901001000028',
      categoryId: catMap['Groceries'] || categories[0].id,
      purchasePrice: 145,
      sellingPrice: 185,
      quantity: 8,
      minStockLevel: 10,
      unit: 'bottle',
    },
    {
      name: 'Assam Gold Tea (500 g)',
      description: 'Strong CTC Assam leaf tea pack',
      productCode: 'BEV-001',
      barcode: '8901002000018',
      categoryId: catMap['Beverages'] || categories[0].id,
      purchasePrice: 190,
      sellingPrice: 245,
      quantity: 24,
      minStockLevel: 8,
      unit: 'pack',
    },
    {
      name: 'Whole Wheat Bread (400 g)',
      description: 'Fresh daily bakery whole wheat loaf',
      productCode: 'DAI-001',
      barcode: '8901003000015',
      categoryId: catMap['Dairy & Bakery'] || categories[0].id,
      purchasePrice: 36,
      sellingPrice: 48,
      quantity: 0,
      minStockLevel: 6,
      unit: 'loaf',
    },
    {
      name: 'Herbal Bath Soap (125 g)',
      description: 'Natural neem & aloe moisturizing bar',
      productCode: 'PER-001',
      barcode: '8901005000019',
      categoryId: catMap['Personal Care'] || categories[0].id,
      purchasePrice: 28,
      sellingPrice: 42,
      quantity: 50,
      minStockLevel: 12,
      unit: 'pcs',
    },
  ];

  for (const prod of sampleProducts) {
    const created = await prisma.product.create({ data: prod });
    if (created.quantity > 0) {
      await prisma.stockMovement.create({
        data: {
          productId: created.id,
          userId: adminUser.id,
          type: 'INITIAL',
          quantityChange: created.quantity,
          previousStock: 0,
          newStock: created.quantity,
          referenceType: 'ADJUSTMENT',
          reason: 'Initial starter inventory',
        },
      });
    }
  }

  await prisma.customer.createMany({
    data: [
      {
        name: 'Rohan Sharma',
        phone: '9876501122',
        email: 'rohan.sharma@example.com',
        address: '42 Green Park Avenue',
        outstandingBalance: 0,
      },
      {
        name: 'Priya Nair',
        phone: '9876503344',
        email: 'priya.nair@example.com',
        address: '19 Lakeview Road',
        outstandingBalance: 0,
      },
    ],
  });

  await prisma.supplier.createMany({
    data: [
      {
        name: 'Metro Wholesale Distributors',
        contactPerson: 'Vikram Mehta',
        phone: '9811122334',
        email: 'orders@metrowholesale.example.com',
        address: 'Plot 14, Industrial Estate',
        outstandingPayment: 0,
      },
      {
        name: 'FreshHarvest Agro Traders',
        contactPerson: 'Anita Verma',
        phone: '9822233445',
        email: 'sales@freshharvest.example.com',
        address: 'APMC Yard, Sector 8',
        outstandingPayment: 0,
      },
    ],
  });

  console.log('[Seed] Seeded optional starter products, customers, and suppliers.');
}

async function runSeed(prismaClient) {
  const prisma = prismaClient || new PrismaClient();
  const shouldDisconnect = !prismaClient;

  try {
    const admin = await seedAdminUser(prisma);
    await seedCategories(prisma);
    await seedSampleDataset(prisma, admin);
  } finally {
    if (shouldDisconnect) {
      await prisma.$disconnect();
    }
  }
}

if (require.main === module) {
  runSeed()
    .then(() => {
      console.log('[Seed] Completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed] Error:', err);
      process.exit(1);
    });
}

module.exports = { runSeed };
