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
const { app, recorder, close } = createApp(prisma, config);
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
  // Cada conexão mantida aberta sai assim que a resposta em andamento termina
  const idle = setInterval(() => server.closeIdleConnections(), 50);
  await close();
  // Chamadas longas demais são cortadas, para dar tempo de gravar as outras
  await Promise.race([closed, new Promise(resolve => setTimeout(resolve, 7_000))]);
  clearInterval(idle);
  // De novo: estas conexões ainda registraram chamadas depois do primeiro fechamento
  await recorder.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());
