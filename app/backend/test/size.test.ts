import assert from 'node:assert/strict';
import test from 'node:test';
import { newProject, newRoute, startApi, type Api } from './helper.js';

const MB = 1024 * 1024;

/** Respostas postas direto no banco, como as de um projeto antigo. */
async function fill(prisma: Api['prisma'], projectId: number, megabytes: number) {
  const route = await prisma.endpoint.create({ data: { projectId, path: '/antiga', method: 'GET', headers: '{}' } });
  for (let order = 0; order < megabytes; order++)
    await prisma.response.create({ data: { endpointId: route.id, statusCode: 200, order, name: `${order}`, responseBody: `${order % 10}`.repeat(MB) } });
  return route.id;
}

test('as respostas de um projeto têm teto de 50 MB, e o antigo acima dele só não cresce', async t => {
  const { prisma, signUp, url } = await startApi(t);
  const as = await signUp();
  const project = await newProject(as);
  const refused = async (method: string, path: string, body?: unknown) => {
    const answer = await as(method, path, body);
    assert.deepEqual([answer.status, answer.body?.code], [413, 'TOO_LARGE'], `${method} ${path}`);
  };
  const small = await newRoute(as, project.id, { path: '/pequena', responses: [{ statusCode: 200, body: 'x'.repeat(1000) }] });
  const old = await fill(prisma, project.id, 50);
  const response = { statusCode: 200, body: 'ab' };

  await refused('POST', `/projects/${project.id}/routes`, { method: 'GET', path: '/nova', responses: [response] });
  await refused('POST', `/routes/${small.id}/responses`, response);
  await refused('POST', `/routes/${small.id}/duplicate`);
  await refused('PATCH', `/responses/${small.responses[0].id}`, { body: 'x'.repeat(1001) });
  const content = JSON.stringify({ mockingbird: 1, routes: [{ method: 'GET', path: '/i', responses: [response] }] });
  await refused('POST', `/projects/${project.id}/import`, { content });

  assert.equal((await as('PATCH', `/responses/${small.responses[0].id}`, { body: 'é'.repeat(500) })).status, 200);
  assert.equal((await as('PATCH', `/responses/${small.responses[0].id}`, { name: 'Nome' })).status, 200);
  assert.equal((await as('PATCH', `/routes/${old}`, { delay: 0 })).status, 200);
  assert.equal((await fetch(`${url}/mock/${project.token}/antiga`)).status, 200);
  assert.equal((await as('POST', `/projects/${(await newProject(as)).id}/import`, { content })).body.created, 1);
  await prisma.response.deleteMany({ where: { endpointId: old, order: { gt: 0 } } });
  assert.equal((await as('POST', `/routes/${old}/duplicate`)).body.responses[0].body, '0'.repeat(MB));
});

test('listar e exportar um projeto grande não o põe inteiro na memória', async t => {
  const { prisma, signUp, url } = await startApi(t);
  const as = await signUp();
  const project = await newProject(as);
  await fill(prisma, project.id, 40);
  const { findMany } = prisma.response;
  let largest = 0;
  prisma.response.findMany = (async (args: any) => {
    const rows = await findMany(args);
    largest = Math.max(largest, rows.reduce((sum, row) => sum + (row.responseBody?.length ?? 0), 0));
    return rows;
  }) as any;
  for (const [path, read] of [
    ['routes', (body: any) => body], ['export', (body: any) => body.routes],
  ] as const) {
    const res = await fetch(`${url}/projects/${project.id}/${path}`, { headers: { Authorization: `Bearer ${as.token}` } });
    const [route] = read(await res.json());
    assert.equal(route.responses.length, 40);
    assert.equal(route.responses.every((r: any, i: number) => r.name === `${i}` && r.body === `${i % 10}`.repeat(MB)), true);
  }
  assert.deepEqual([largest > 0, largest <= 2 * MB], [true, true]);
});

test('quem desiste no meio da leitura não deixa erro nem trabalho para trás', async t => {
  const { prisma, signUp, url } = await startApi(t);
  const as = await signUp();
  const project = await newProject(as);
  await fill(prisma, project.id, 40);
  const errors = t.mock.method(console, 'error', () => {});
  const abort = new AbortController();
  const res = await fetch(`${url}/projects/${project.id}/routes`, { headers: { Authorization: `Bearer ${as.token}` }, signal: abort.signal });
  await res.body!.getReader().read();
  abort.abort();
  assert.equal((await as('GET', '/me')).status, 200);
  assert.equal(errors.mock.callCount(), 0);
});
