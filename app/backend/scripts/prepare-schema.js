#!/usr/bin/env node
// Prepara o SQLite do desenvolvimento: gera o schema a partir do oficial, que é
// o do PostgreSQL.
// Com PostgreSQL não há nada a fazer: valem as migrações.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const file = name => fileURLToPath(new URL(`../prisma/${name}`, import.meta.url));

if (!process.env.DATABASE_URL) dotenv.config({ quiet: true });
const url = process.env.DATABASE_URL || 'file:./prisma/dev.db';

if (!/^postgres(ql)?:\/\//.test(url)) {
  const schema = readFileSync(file('schema.prisma'), 'utf8');
  writeFileSync(file('schema.sqlite.prisma'), schema.replace('provider = "postgresql"', 'provider = "sqlite"'));
}
