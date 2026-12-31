import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/**
 * Roda antes do servidor, no Docker. Uma migração interrompida (queda de luz,
 * container morto) deixa um registro de falha que o Prisma se recusa a passar.
 * Esta é atômica, então dá para saber em que lado ela parou e seguir sozinha.
 */
const ATOMIC = '20261230230000_routes_and_calls';

const CLI = fileURLToPath(import.meta.resolve('prisma/build/index.js'));
const prismaCli = (...args: string[]) =>
  spawnSync(process.execPath, [CLI, 'migrate', ...args], { stdio: 'inherit' }).status === 0;

/** Migrações iniciadas que nem terminaram nem foram desfeitas, e se a atômica chegou ao fim. */
async function readState() {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const failed = await db.query<{ migration_name: string }>(
      'SELECT "migration_name" FROM "_prisma_migrations" WHERE "finished_at" IS NULL AND "rolled_back_at" IS NULL');
    // A última coisa que a migração cria
    const last = await db.query(
      `SELECT 1 FROM pg_constraint WHERE conname = 'Call_endpointId_fkey' AND conrelid = to_regclass('"Call"')`);
    return { failed: failed.rows.map(row => row.migration_name), complete: last.rows.length > 0 };
  } finally {
    await db.end();
  }
}

async function migrate(): Promise<boolean> {
  if (prismaCli('deploy')) return true;
  const state = await readState().catch(() => null);
  if (!state) {
    console.error('Database migration failed: could not read the database. See the error above.');
    return false;
  }
  if (state.failed.length !== 1 || state.failed[0] !== ATOMIC) {
    console.error(`Database migration failed${state.failed.length ? ` at ${state.failed.join(', ')}` : ''}.`
      + ' Nothing was changed automatically: see the error above and restore a backup if needed.');
    return false;
  }
  // Pode ter sido interrompida ou estar rodando em outra instância; neste caso o Prisma, que usa uma trava, recusa
  console.log(`Migration ${ATOMIC} is not recorded as finished: ${state.complete ? 'marking it as applied' : 'trying again'}`);
  if (prismaCli('resolve', state.complete ? '--applied' : '--rolled-back', ATOMIC) && prismaCli('deploy')) return true;
  console.error(`Could not complete migration ${ATOMIC}: see the error above. Another instance may still be running it`
    + ' (wait for it and start again), or it may have failed.');
  return false;
}

process.exit(await migrate() ? 0 : 1);
