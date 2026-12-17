const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const backendRoot = path.resolve(__dirname, '../..');
const envPath = path.join(backendRoot, '.env');

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('change_this'))) {
  throw new Error('JWT_SECRET must be set to a strong secret in production.');
}

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./shopkeeper.db';
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number(process.env.PORT) || 5000,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET || 'dev_local_shopkeeper_secret_replace_in_prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  seedAdminName: process.env.SEED_ADMIN_NAME || 'Store Administrator',
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL || '',
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD || '',
  seedDefaultCategories: process.env.SEED_DEFAULT_CATEGORIES !== 'false',
  seedSampleData: process.env.SEED_SAMPLE_DATA === 'true',
  store: {
    name: process.env.STORE_NAME || 'Shopkeeper Pro Retail Store',
    address: process.env.STORE_ADDRESS || '123 Market Street, City Center',
    phone: process.env.STORE_PHONE || '+91 98765 43210',
    gstin: process.env.STORE_GSTIN || '',
  },
};

module.exports = env;
