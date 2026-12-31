import dotenv from 'dotenv';
import { createApp } from './app.js';
import { readConfig } from './config.js';
import { createPrisma, DEFAULT_DATABASE_URL, isPostgres } from './db.js';
import { keepAlive } from './keepAlive.js';

// No Docker as variáveis já vêm do docker-compose.yml
if (!process.env.DATABASE_URL) dotenv.config({ quiet: true });

const config = readConfig(process.env);
const databaseUrl = process.env.DATABASE_URL || DEFAULT_DATABASE_URL;
const prisma = await createPrisma(databaseUrl);
const { app, close } = createApp(prisma, config);
const port = Number(process.env.PORT || 3000);

// Sem HOST, atende em todas as interfaces, como sempre foi
const server = app.listen(port, process.env.HOST ?? '', error => {
  if (error) throw error;
  keepAlive();
  console.log(`Mockingbird API on port ${port} (${isPostgres(databaseUrl) ? 'PostgreSQL' : 'SQLite'})`);
});

async function shutdown() {
  setTimeout(() => process.exit(1), 10_000).unref();
  const closed = new Promise(resolve => server.close(resolve));
  await close();
  server.closeIdleConnections();
  await closed;
  await prisma.$disconnect();
  process.exit(0);
}
process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());
