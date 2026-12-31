import { rmSync } from 'node:fs'

/** O banco temporário só serve a uma execução. */
export default function teardown() {
  const db = process.env.E2E_DB
  if (db) for (const end of ['', '-journal', '-wal', '-shm']) rmSync(db + end, { force: true })
}
