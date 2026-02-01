import { defineConfig, env } from 'prisma/config';
import { config } from 'dotenv';

// Only load .env file if DATABASE_URL is not already set (Docker sets it via docker-compose.yml)
if (!process.env.DATABASE_URL) {
  config();
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  engine: 'classic',
  datasource: {
    url: env('DATABASE_URL'),
  },
});
