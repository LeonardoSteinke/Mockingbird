#!/usr/bin/env node
// Prepara o SQLite do desenvolvimento: gera o schema a partir do oficial, que é
// o do PostgreSQL, e atualiza um banco no formato antigo sem perder dados.
// Com PostgreSQL não há nada a fazer: valem as migrações.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const file = name => fileURLToPath(new URL(`../prisma/${name}`, import.meta.url));

if (!process.env.DATABASE_URL) dotenv.config({ quiet: true });
const url = process.env.DATABASE_URL || 'file:./prisma/dev.db';

if (!/^postgres(ql)?:\/\//.test(url)) {
  const schema = readFileSync(file('schema.prisma'), 'utf8');
  writeFileSync(file('schema.sqlite.prisma'), schema.replace('provider = "postgresql"', 'provider = "sqlite"'));

  const path = url.replace(/^file:/, '');
  if (existsSync(path)) {
    const { createClient } = await import('@libsql/client');
    const db = createClient({ url });
    const { rows } = await db.execute(`SELECT 1 FROM pragma_table_info('Endpoint') WHERE name = 'activeResponseStatusCode'`);
    if (rows.length > 0) {
      await db.executeMultiple(readFileSync(file('sqlite-upgrade.sql'), 'utf8'));
      console.log('SQLite database upgraded to the current format');
    }
    db.close();
  }
}
