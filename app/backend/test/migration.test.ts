import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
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
  // Sem o `prisma generate` de db:prepare: ele trocaria o cliente em uso pelos outros testes
  for (let run = 0; run < 2; run++) {
    execFileSync(process.execPath, ['scripts/prepare-schema.js'], { env, stdio: 'pipe' });
    execFileSync('npx', ['prisma', 'db', 'push'], { env, stdio: 'pipe' });
  }

  const db = createClient({ url });
  const values = async (sql: string) => (await db.execute(sql)).rows.map(row => Array.from(row));
  assert.deepEqual(await values(ACTIVE), EXPECTED);
  assert.deepEqual(await values(ORDERS), [[0], [1], [2]]);
  assert.deepEqual(await values('SELECT COUNT(*) FROM "Call"'), [[0]]);
  db.close();
});

// Cria e apaga bancos só para isto: TEST_POSTGRES_URL=postgresql://...
const postgresUrl = process.env.TEST_POSTGRES_URL;
const skip = !postgresUrl && 'sem TEST_POSTGRES_URL';
let databases = 0;

/** Banco novo no formato antigo, com as migrações antigas já registradas. */
async function legacyDatabase(t: test.TestContext, data = LEGACY_DATA) {
  const name = `migration_test_${process.pid}_${++databases}`;
  const admin = new pg.Client({ connectionString: postgresUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  const url = Object.assign(new URL(postgresUrl!), { pathname: `/${name}` }).href;
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  t.after(async () => {
    await db.end();
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  });
  const env = { ...process.env, DATABASE_URL: url };
  for (const old of readdirSync('prisma/migrations').filter(name => /^\d/.test(name) && name < NEW).sort()) {
    await db.query(migration(old));
    execFileSync('npx', ['prisma', 'migrate', 'resolve', '--applied', old], { env, stdio: 'pipe' });
  }
  await db.query(data);
  const values = async (text: string) => (await db.query({ text, rowMode: 'array' })).rows;
  /** O mesmo que o container roda ao subir. */
  const start = () => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/migrate.ts'], { env, detached: true });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    return { child, done: new Promise<{ code: number | null; output: string }>(resolve =>
      child.on('close', code => resolve({ code, output }))) };
  };
  /** Para no meio da migração, com a primeira tabela já alterada, e mata quem a rodava. */
  const interrupt = async () => {
    const blocker = new pg.Client({ connectionString: url });
    await blocker.connect();
    await blocker.query('BEGIN; LOCK TABLE "Endpoint" IN ACCESS SHARE MODE');
    const run = start();
    const waiting = `SELECT pid FROM pg_stat_activity WHERE datname = '${name}' AND wait_event_type = 'Lock'`;
    let pid: number | undefined;
    while (!pid && run.child.exitCode === null) pid = (await values(waiting))[0]?.[0];
    process.kill(-run.child.pid!, 'SIGKILL');
    await run.done;
    await db.query('SELECT pg_terminate_backend($1)', [pid]);
    await blocker.end();
    while ((await db.query('SELECT 1 FROM pg_stat_activity WHERE pid = $1', [pid])).rowCount) await setTimeout(50);
  };
  const newColumns = () => values(`SELECT 1 FROM information_schema.columns
    WHERE (table_name, column_name) IN (('Response', 'name'), ('Endpoint', 'activeResponseId'))`);
  const assertMigrated = async () => {
    assert.deepEqual(await values(ACTIVE), EXPECTED);
    assert.deepEqual(await values(ORDERS), [[0], [1], [2]]);
  };
  return { db, values, start, interrupt, newColumns, assertMigrated };
}

test('a migração do PostgreSQL preserva os dados', { skip }, async t => {
  const { start, assertMigrated } = await legacyDatabase(t);
  for (let run = 0; run < 2; run++) assert.equal((await start().done).code, 0);
  await assertMigrated();
});

test('migração interrompida não deixa nada pela metade e se resolve na subida seguinte', { skip }, async t => {
  const { start, interrupt, newColumns, assertMigrated } = await legacyDatabase(t);
  await interrupt();
  assert.equal((await newColumns()).length, 0);
  const { code, output } = await start().done;
  assert.equal(code, 0, output);
  await assertMigrated();
});

test('migração que terminou sem conseguir anotar o fim é reconhecida', { skip }, async t => {
  const { start, db, assertMigrated } = await legacyDatabase(t);
  assert.equal((await start().done).code, 0);
  await db.query(`UPDATE "_prisma_migrations" SET "finished_at" = NULL, "applied_steps_count" = 0 WHERE "migration_name" = '${NEW}'`);
  const { code, output } = await start().done;
  assert.equal(code, 0, output);
  await assertMigrated();
});

test('com outra instância migrando, a segunda desiste sem mexer em nada nem afirmar o que não sabe', { skip }, async t => {
  const { db, start, values, assertMigrated } = await legacyDatabase(t);
  await db.query('BEGIN; LOCK TABLE "Endpoint" IN ACCESS SHARE MODE');
  const first = start();
  const waiting = `SELECT 1 FROM pg_locks WHERE NOT granted AND locktype = 'relation' AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
  while (first.child.exitCode === null && (await values(waiting)).length === 0) await setTimeout(50);
  const { code, output } = await start().done;
  assert.equal(code, 1);
  assert.match(output, /Another instance may still be running it/);
  assert.doesNotMatch(output, /failed again|was interrupted|data is as it was/);
  await db.query('COMMIT');
  assert.equal((await first.done).code, 0);
  assert.deepEqual(await values('SELECT 1 FROM "_prisma_migrations" WHERE "finished_at" IS NULL OR "rolled_back_at" IS NOT NULL'), []);
  await assertMigrated();
});

test('falha em outra migração não é resolvida sozinha', { skip }, async t => {
  const { start, db, newColumns } = await legacyDatabase(t);
  await db.query(`UPDATE "_prisma_migrations" SET "finished_at" = NULL WHERE "migration_name" = '20260131225610_add_user'`);
  const { code, output } = await start().done;
  assert.deepEqual([code, /failed at 20260131225610_add_user/.test(output), (await newColumns()).length], [1, true, 0]);
});

test('12 mil respostas migram em poucos segundos', { skip }, async t => {
  const { db, values } = await legacyDatabase(t, `
    INSERT INTO "User" ("id","login","name","password") VALUES (1,'ana','Ana','x');
    INSERT INTO "Project" ("id","name","token","userId","updatedAt") VALUES (1,'Loja','tok',1,now());
    INSERT INTO "Endpoint" ("id","path","method","statusCode","responseBody","activeResponseStatusCode","projectId","updatedAt")
      SELECT i, '/' || i, 'GET', 200, '{}', 201, 1, now() FROM generate_series(1, 6000) i;
    INSERT INTO "Response" ("statusCode","responseBody","endpointId")
      SELECT code, repeat('x', 500), i FROM generate_series(1, 6000) i, unnest(ARRAY[200, 201]) code;`);
  const started = performance.now();
  await db.query(migration(NEW));
  const ms = performance.now() - started;
  t.diagnostic(`${Math.round(ms)} ms`);
  assert.equal(ms < 5000, true, `${ms} ms`);
  assert.deepEqual(await values('SELECT r."statusCode", r."order", COUNT(*)::int FROM "Endpoint" e JOIN "Response" r ON r."id" = e."activeResponseId" GROUP BY 1, 2'), [[201, 1, 6000]]);
});
