import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { Agent, get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createPrisma } from '../src/db.js';

for (const keepAlive of [false, true])
  test(`ao parar, termina de responder e registra as chamadas em andamento (keepAlive: ${keepAlive})`, t => stopWhileAnswering(t, keepAlive));

async function stopWhileAnswering(t: test.TestContext, keepAlive: boolean) {
  const folder = mkdtempSync(join(tmpdir(), 'mockingbird-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const url = `file:${join(folder, 'test.db')}`;
  copyFileSync('prisma/test.db', join(folder, 'test.db'));
  const prisma = await createPrisma(url);
  t.after(() => prisma.$disconnect());
  await prisma.user.create({ data: {
    login: 'ana', name: 'Ana', password: 'x',
    projects: { create: { name: 'Loja', token: 'tok', endpoints: { create: {
      method: 'GET', path: '/lenta', delay: 2000, responses: { create: { statusCode: 200, responseBody: '1' } },
    } } } },
  } });

  const port = 20_000 + process.pid % 20_000 + Number(keepAlive);
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'],
    { env: { ...process.env, DATABASE_URL: url, JWT_SECRET: 'segredo', HOST: '127.0.0.1', PORT: `${port}` }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => server.kill('SIGKILL'));
  const exited = new Promise(resolve => server.on('exit', resolve));
  await new Promise(resolve => server.stdout.once('data', resolve));

  const mock = `http://127.0.0.1:${port}/mock/tok/lenta`;
  const agent = new Agent({ keepAlive });
  t.after(() => agent.destroy());
  const answers = Array.from({ length: 5 }, () => new Promise(resolve => {
    get(mock, { agent }, res => { res.resume(); resolve(res.statusCode); });
  }));
  // Tempo para os pedidos chegarem, mesmo numa máquina ocupada
  await new Promise(resolve => setTimeout(resolve, 1200));
  server.kill('SIGTERM');
  assert.deepEqual(await Promise.all(answers), [200, 200, 200, 200, 200]);
  const answered = performance.now();
  assert.equal(await exited, 0);
  assert.equal(await prisma.call.count(), 5);
  assert.equal(performance.now() - answered < 3000, true);
}
