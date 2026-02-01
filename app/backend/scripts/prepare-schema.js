#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const schemaPath = join(__dirname, '..', 'prisma', 'schema.prisma');
const databaseUrl = process.env.DATABASE_URL || '';

// Detecta o provider baseado na DATABASE_URL
const provider = databaseUrl.startsWith('postgresql://') ? 'postgresql' : 'sqlite';

// Lê o schema atual
let schema = readFileSync(schemaPath, 'utf8');

// Substitui o provider
if (provider === 'postgresql') {
  schema = schema.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
} else {
  schema = schema.replace(/provider\s*=\s*"postgresql"/, 'provider = "sqlite"');
}

// Escreve de volta
writeFileSync(schemaPath, schema);

console.log(`✓ Schema configurado para: ${provider}`);
