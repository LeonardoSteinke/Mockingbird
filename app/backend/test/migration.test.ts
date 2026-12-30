import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createClient } from '@libsql/client';
import pg from 'pg';
import { ACTIVE, EXPECTED, LEGACY_DATA, ORDERS } from './legacy.js';

const NEW = '20261230230000_routes_and_calls';
const migration = (name: string) => readFileSync(`prisma/migrations/${name}/migration.sql`, 'utf8');

test('SQLite no formato antigo é atualizado sem perder dados', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'mockingbird-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const url = `file:${join(folder, 'dev.db')}`;
  const before = createClient({ url });
  await before.executeMultiple(migration('20260131182439_init')
    .replaceAll(/"id" SERIAL NOT NULL/g, '"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT')
    .replaceAll(/,\s+CONSTRAINT "\w+" PRIMARY KEY \("id"\)/g, '')
    .replaceAll(/TIMESTAMP\(3\)/g, 'DATETIME')
    .replaceAll(/ALTER TABLE .*;/g, '') + LEGACY_DATA);
  before.close();

  const env = { ...process.env, DATABASE_URL: url };
  for (let run = 0; run < 2; run++) execFileSync('npm', ['run', 'db:prepare'], { env, stdio: 'pipe' });

  const db = createClient({ url });
  const values = async (sql: string) => (await db.execute(sql)).rows.map(row => Array.from(row));
  assert.deepEqual(await values(ACTIVE), EXPECTED);
  assert.deepEqual(await values(ORDERS), [[0], [1], [2]]);
  assert.deepEqual(await values('SELECT COUNT(*) FROM "Call"'), [[0]]);
  db.close();
});

// Precisa de um banco vazio só para isto: TEST_POSTGRES_URL=postgresql://...
const postgresUrl = process.env.TEST_POSTGRES_URL;
test('a migração do PostgreSQL preserva os dados', { skip: !postgresUrl && 'sem TEST_POSTGRES_URL' }, async t => {
  const db = new pg.Client({ connectionString: postgresUrl });
  await db.connect();
  t.after(async () => {
    await db.query('DROP SCHEMA IF EXISTS migration_test CASCADE');
    await db.end();
  });
  await db.query('CREATE SCHEMA migration_test; SET search_path TO migration_test');
  const old = readdirSync('prisma/migrations').filter(name => /^\d/.test(name) && name < NEW).sort();
  for (const name of old) await db.query(migration(name));
  await db.query(LEGACY_DATA);
  await db.query(migration(NEW));
  const values = async (text: string) => (await db.query({ text, rowMode: 'array' })).rows;
  assert.deepEqual(await values(ACTIVE), EXPECTED);
  assert.deepEqual(await values(ORDERS), [[0], [1], [2]]);
});
