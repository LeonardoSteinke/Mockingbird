import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// No Docker as variáveis já vêm do docker-compose.yml
if (!process.env.DATABASE_URL) config({ quiet: true });

const url = process.env.DATABASE_URL || 'file:./prisma/dev.db';

export default defineConfig({
  // O do SQLite é gerado por scripts/prepare-schema.js
  schema: /^postgres(ql)?:\/\//.test(url) ? 'prisma/schema.prisma' : 'prisma/schema.sqlite.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url },
});
