const env = require('./config/env');
const { initializeDatabase, prisma } = require('./config/database');
const app = require('./app');

async function startServer() {
  try {
    await initializeDatabase();

    const server = app.listen(env.port, () => {
      console.log(`[Server] Shopkeeper Management System API running on http://localhost:${env.port}`);
      console.log(`[Server] Environment: ${env.nodeEnv}`);
    });

    const shutdown = async (signal) => {
      console.log(`\n[Server] ${signal} received. Closing server and database connections...`);
      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[Server] Startup failed:', err);
    await prisma.$disconnect();
    process.exit(1);
  }
}

startServer();
