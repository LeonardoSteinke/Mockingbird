import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { CallHub } from '../src/callHub.js';
import { CallRecorder, type NewCall } from '../src/callRecorder.js';
import { newProject, newRoute, startApi, type As } from './helper.js';

async function setup(t: test.TestContext) {
  const api = await startApi(t);
  const as = await api.signUp();
  const project = await newProject(as);
  const mock = (path: string, init?: RequestInit) => fetch(`${api.url}/mock/${project.token}${path}`, init);
  /** Espera a gravação, que acontece depois da resposta. */
  const calls = async (count: number, query = '') => {
    for (let i = 0; ; i++) {
      const { body } = await as('GET', `/projects/${project.id}/calls${query}`);
      if (body.calls.length >= count || i > 100) return body as { calls: any[]; hasMore: boolean };
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  };
  return { ...api, as, project, mock, calls };
}

const sample = (projectId: number, extra: Partial<NewCall> = {}): NewCall => ({
  projectId, method: 'GET', path: '/a', query: '', requestHeaders: '{}', statusCode: 200, durationMs: 1, ...extra,
});

test('guarda a chamada sem segredos e sem IP', async t => {
  const { as, project, mock, calls } = await setup(t);
  const route = await newRoute(as, project.id, { path: '/a/:id', method: 'POST', responses: [{ statusCode: 201, body: '{ "ok": 1 }' }] });
  await mock('/a/1?b=2&c=3', {
    method: 'POST', body: 'olá\0',
    headers: {
      Authorization: 'Bearer segredo', Cookie: 'a=segredo', 'X-Api-Key': 'segredo', 'Proxy-Authorization': 'segredo',
      'X-Forwarded-For': '203.0.113.9', 'CF-Connecting-IP': '203.0.113.9', 'X-Real-IP': '203.0.113.9', 'X-Livre': 'sim',
    },
  });
  const [call] = (await calls(1)).calls;
  assert.deepEqual({ ...call, id: 0, durationMs: 0, createdAt: '', requestHeaders: {} }, {
    id: 0, routeId: route.id, method: 'POST', path: '/a/1', query: 'b=2&c=3', requestHeaders: {}, requestBody: 'olá\ufffd',
    requestTruncated: false, statusCode: 201, responseBody: '{ "ok": 1 }', responseTruncated: false, durationMs: 0, createdAt: '',
  });
  assert.equal(call.requestHeaders.authorization, '•••');
  assert.equal(call.requestHeaders['x-livre'], 'sim');
  assert.doesNotMatch(JSON.stringify(call), /segredo|203\.0\.113/);
  assert.equal((await as('GET', '/projects')).body[0].callCount24h, 1);
  assert.equal((await as('GET', '/projects')).body[0].lastCallAt, call.createdAt);
});

test('registra 404, 401 de rota e 413, mas não token inválido nem preflight', async t => {
  const { as, project, mock, calls, call } = await setup(t);
  await newRoute(as, project.id, { path: '/a', authType: 'bearer', authValue: 'x' });
  await call('GET', '/mock/errado/a');
  await mock('/a', { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'GET' } });
  await mock('/a');
  await mock('/nada');
  await mock('/a', { method: 'POST', body: 'x'.repeat(1_100_000) });
  const list = (await calls(3)).calls;
  assert.deepEqual(list.map(c => c.statusCode).sort(), [401, 404, 413]);
  assert.deepEqual(list.find(c => c.statusCode === 404).responseBody, '{"error":"Endpoint not found"}');
  assert.equal(list.find(c => c.statusCode === 404).routeId, null);
});

test('corpos são cortados em 64 KB, sem partir caractere, e gzip fica legível', async t => {
  const { as, project, mock, calls } = await setup(t);
  await newRoute(as, project.id, { path: '/a', method: 'POST', responses: [{ statusCode: 200, body: `"${'r'.repeat(70_000)}"` }] });
  assert.equal((await (await mock('/a', { method: 'POST', body: `x${'é'.repeat(40_000)}` })).text()).length, 70_002);
  await mock('/a', { method: 'POST', body: gzipSync('legível'), headers: { 'Content-Encoding': 'gzip' } });
  await mock('/a', { method: 'POST', body: gzipSync(Buffer.alloc(50_000_000)), headers: { 'Content-Encoding': 'gzip' } });
  const list = (await calls(3)).calls;
  const cut = list.find(c => c.requestBody.startsWith('xé'));
  assert.deepEqual([cut.requestTruncated, cut.responseTruncated, cut.responseBody.length], [true, true, 65_536]);
  assert.equal(cut.requestBody, `x${'é'.repeat(32_767)}`);
  assert.equal(list.some(c => c.requestBody === 'legível' && !c.requestTruncated), true);
});

test('pagina da mais nova para a mais antiga, filtra por rota e limpa', async t => {
  const { as, project, prisma, calls } = await setup(t);
  const route = await newRoute(as, project.id, { path: '/a' });
  await prisma.call.createMany({ data: Array.from({ length: 5 }, (_, i) => sample(project.id, { endpointId: i % 2 ? route.id : null })) });
  const page = await calls(2, '?limit=2');
  assert.deepEqual([page.calls.map(c => c.id), page.hasMore], [[5, 4], true]);
  const end = await calls(3, '?limit=3&before=4');
  assert.deepEqual([end.calls.map(c => c.id), end.hasMore], [[3, 2, 1], false]);
  assert.deepEqual((await calls(2, `?routeId=${route.id}`)).calls.map(c => c.id), [4, 2]);
  assert.equal((await as('GET', `/projects/${project.id}/calls?limit=x`)).body.field, 'limit');
  await as('DELETE', `/routes/${route.id}`);
  assert.deepEqual((await calls(5)).calls.map(c => c.routeId), [null, null, null, null, null]);
  assert.equal((await as('DELETE', `/projects/${project.id}/calls`)).status, 204);
  assert.deepEqual((await calls(0)).calls, []);
});

test('mantém só as mais recentes por projeto, sem podar a cada chamada', async t => {
  const { as, project, prisma } = await setup(t);
  const other = await newProject(as);
  await prisma.call.create({ data: sample(other.id) });
  let prunes = 0;
  const { deleteMany } = prisma.call;
  prisma.call.deleteMany = ((args: any) => { prunes++; return deleteMany(args); }) as typeof deleteMany;
  const hub = new CallHub();
  const recorder = new CallRecorder(prisma, hub, { keep: 10, pruneDelayMs: 50 });
  for (let i = 0; i < 40; i++) {
    recorder.record(sample(project.id, { path: `/${i}` }));
    if (i % 8 === 0) await recorder.flush();
  }
  await recorder.flush();
  await recorder.close();
  const left = await prisma.call.findMany({ where: { projectId: project.id }, orderBy: { id: 'asc' } });
  assert.deepEqual(left.map(c => c.path), Array.from({ length: 10 }, (_, i) => `/${i + 30}`));
  assert.equal(await prisma.call.count({ where: { projectId: other.id } }), 1);
  assert.equal(prunes <= 3, true, `${prunes} podas`);
  hub.close();
});

test('banco parado: a fila tem teto e o mock continua respondendo', async t => {
  const { as, project, prisma, mock, recorder } = await setup(t);
  await newRoute(as, project.id, { path: '/a' });
  const { createManyAndReturn } = prisma.call;
  let release = () => {};
  const blocked = new Promise<void>(resolve => { release = resolve; });
  prisma.call.createManyAndReturn = (async (args: any) => { await blocked; return createManyAndReturn(args); }) as any;
  for (let i = 0; i < 300; i++) recorder.record(sample(project.id, { requestBody: 'x'.repeat(65_536) }));
  assert.equal((await mock('/a')).status, 200);
  release();
  await recorder.flush();
  const count = await prisma.call.count();
  assert.equal(count > 50 && count < 150, true, `${count} gravadas`);
});

test('rota ou projeto apagado durante a gravação não perde as outras chamadas', async t => {
  const { project, prisma, recorder } = await setup(t);
  recorder.record(sample(project.id));
  recorder.record(sample(project.id, { endpointId: 999, path: '/sem-rota' }));
  recorder.record(sample(999));
  await recorder.flush();
  assert.deepEqual((await prisma.call.findMany({ orderBy: { id: 'asc' } })).map(c => [c.path, c.endpointId]), [['/a', null], ['/sem-rota', null]]);
});

async function openStream(url: string, projectId: number, as: As, signal: AbortSignal) {
  const res = await fetch(`${url}/projects/${projectId}/calls/stream`, { headers: { Authorization: `Bearer ${as.token}` }, signal });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  const until = async (pattern: RegExp) => {
    for (;;) {
      const found = pattern.exec(text);
      if (found) return found;
      const { value, done } = await reader.read();
      if (done) throw new Error('fim');
      text += value;
    }
  };
  return { res, until, reader };
}

test('transmite as chamadas ao vivo só para o dono, e solta quem sai', async t => {
  const { url, as, signUp, project, mock, hub, calls } = await setup(t);
  await newRoute(as, project.id, { path: '/a' });
  const abort = new AbortController();
  const stream = await openStream(url, project.id, as, abort.signal);
  assert.match(stream.res.headers.get('content-type')!, /^text\/event-stream/);
  await stream.until(/: connected/);
  await mock('/a');
  const sent = JSON.parse((await stream.until(/data: (.*)\n\n/))[1]!);
  assert.deepEqual(sent, (await calls(1)).calls[0]);

  assert.equal((await (await signUp())('GET', `/projects/${project.id}/calls/stream`)).status, 404);
  assert.equal(hub.count(project.id), 1);
  abort.abort();
  for (let i = 0; hub.count(project.id) && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(hub.count(project.id), 0);
});

test('cliente lento é derrubado em vez de acumular memória; excesso é recusado', async t => {
  const { url, as, project, hub } = await setup(t);
  const { request } = await import('node:http');
  const paused = request(`${url}/projects/${project.id}/calls/stream`, { headers: { Authorization: `Bearer ${as.token}` } });
  paused.on('error', () => {});
  await new Promise<void>(resolve => { paused.on('response', res => { res.on('error', () => {}); resolve(); }).end(); });
  for (let i = 0; i < 200 && hub.count(project.id); i++) {
    hub.publish(project.id, 'x'.repeat(200_000));
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(hub.count(project.id), 0);

  const abort = new AbortController();
  for (let i = 0; i < 20; i++) await (await openStream(url, project.id, as, abort.signal)).until(/connected/);
  assert.equal((await as('GET', `/projects/${project.id}/calls/stream`)).body.code, 'RATE_LIMITED');
  abort.abort();
});

test('apagar o projeto encerra a transmissão', async t => {
  const { url, as, project } = await setup(t);
  const stream = await openStream(url, project.id, as, new AbortController().signal);
  await stream.until(/connected/);
  await as('DELETE', `/projects/${project.id}`);
  assert.equal((await stream.reader.read()).done, true);
});

test('chamadas de outra conta não existem', async t => {
  const { signUp, project } = await setup(t);
  const other = await signUp();
  for (const method of ['GET', 'DELETE']) assert.equal((await other(method, `/projects/${project.id}/calls`)).status, 404);
});

test('limpar as chamadas termina mesmo com chamadas chegando sem parar', async t => {
  const { as, project, prisma, recorder } = await setup(t);
  const { createManyAndReturn } = prisma.call;
  prisma.call.createManyAndReturn = (async (args: any) => {
    await new Promise(resolve => setTimeout(resolve, 20));
    return createManyAndReturn(args);
  }) as any;
  let busy = true;
  const load = (async () => {
    while (busy) {
      for (let i = 0; i < 20; i++) recorder.record(sample(project.id));
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  })();
  await new Promise(resolve => setTimeout(resolve, 100));
  const old = await prisma.call.findFirstOrThrow();
  const cleared = await Promise.race([
    as('DELETE', `/projects/${project.id}/calls`).then(({ status }) => status),
    new Promise(resolve => setTimeout(resolve, 3000, 'não terminou')),
  ]);
  busy = false;
  prisma.call.createManyAndReturn = createManyAndReturn;
  await load;
  assert.equal(cleared, 204);
  assert.equal(await prisma.call.findUnique({ where: { id: old.id } }), null);
});
