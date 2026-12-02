import env from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';

async function main() {
  try {
    await connectDB(env.mongoUri);
  } catch (err) {
    console.error(`\n[db] Could not connect to MongoDB at ${env.mongoUri}\n     ${err.message}\n     Is MongoDB running? (docker compose up -d)\n`);
    process.exit(1);
  }
  console.log('[db] connected');

  const server = createApp().listen(env.port, () => console.log(`[api] listening on http://localhost:${env.port}`));

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} received, shutting down…`);
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main();
