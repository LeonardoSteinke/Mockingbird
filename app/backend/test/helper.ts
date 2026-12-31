import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { createApp } from '../src/app.js';
import type { Config } from '../src/config.js';
import { createPrisma } from '../src/db.js';

export const ORIGIN = 'http://site.test';
export const PASSWORD = 'uma-senha-longa';

/** Sobe a API numa porta livre, com um SQLite só deste teste. */
export async function startApi(t: TestContext, config: Partial<Config> = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'mockingbird-'));
  copyFileSync('prisma/test.db', join(folder, 'test.db'));
  const prisma = await createPrisma(`file:${join(folder, 'test.db')}`);
  const api = createApp(prisma, { jwtSecret: 'segredo', allowedOrigins: [ORIGIN], registrationOpen: true, ...config });
  const server = api.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => {
    await api.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await prisma.$disconnect();
    rmSync(folder, { recursive: true });
  });

  /** Chamada JSON; o corpo volta sem tipo, para os testes conferirem. */
  const call = async (method: string, path: string, body?: unknown, token?: string, headers: Record<string, string> = {}) => {
    const res = await fetch(url + path, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json: any;
    try { json = JSON.parse(text); } catch { json = undefined; }
    return { status: res.status, headers: res.headers, text, body: json };
  };

  /** Conta nova; devolve uma função que chama a API como ela. */
  let accounts = 0;
  const signUp = async () => {
    const user = await prisma.user.create({ data: { login: `conta${++accounts}`, name: 'Conta', password: 'x' } });
    const { signToken } = await import('../src/auth.js');
    const token = signToken(user, 'segredo');
    const as = (method: string, path: string, body?: unknown, headers?: Record<string, string>) =>
      call(method, path, body, token, headers);
    return Object.assign(as, { token, user });
  };

  return { ...api, prisma, url, call, signUp };
}

export type Api = Awaited<ReturnType<typeof startApi>>;
export type As = Awaited<ReturnType<Api['signUp']>>;

export async function newProject(as: As) {
  const { body } = await as('POST', '/projects', { name: 'Loja' });
  return body as { id: number; token: string };
}

export async function newRoute(as: As, projectId: number, input: Record<string, unknown>) {
  const { status, body, text } = await as('POST', `/projects/${projectId}/routes`, { method: 'GET', ...input });
  if (status !== 201) throw new Error(text);
  return body;
}
