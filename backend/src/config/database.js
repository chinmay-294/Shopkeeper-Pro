const path = require('path');
const { execFileSync } = require('child_process');
const { PrismaClient } = require('@prisma/client');
const env = require('./env');
const { runSeed } = require('../../prisma/seed');

const backendRoot = path.resolve(__dirname, '../..');

const prisma = new PrismaClient({
  log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
});

function runPrismaMigrations() {
  const prismaCliEntry = require.resolve('prisma/build/index.js', { paths: [backendRoot] });
  execFileSync(process.execPath, [prismaCliEntry, 'migrate', 'deploy'], {
    cwd: backendRoot,
    env: process.env,
    stdio: 'pipe',
  });
}

async function initializeDatabase() {
  try {
    console.log('[DB] Running Prisma migrations to initialize/update SQLite database...');
    runPrismaMigrations();

    await prisma.$connect();
    await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON;');
    await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');

    await runSeed(prisma);
    console.log('[DB] SQLite database ready.');
  } catch (error) {
    console.error('[DB] Failed to initialize database:', error.message);
    if (error.stderr) {
      console.error(error.stderr.toString());
    }
    throw error;
  }
}

module.exports = {
  prisma,
  initializeDatabase,
};
