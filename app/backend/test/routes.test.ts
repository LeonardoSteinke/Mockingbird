import assert from 'node:assert/strict';
import test from 'node:test';
import { newProject, newRoute, startApi } from './helper.js';

test('rota nasce com uma resposta 200 {} e os campos do contrato', async t => {
  const as = await (await startApi(t)).signUp();
  const { id: projectId } = await newProject(as);
  const route = await newRoute(as, projectId, { path: '/users', method: 'get' });
  assert.deepEqual(route, {
    id: route.id, projectId, name: '', method: 'GET', path: '/users', delay: 0, authType: 'none', authValue: '',
    headers: {}, order: 0, activeResponseId: route.responses[0].id,
    responses: [{ id: route.responses[0].id, name: '', statusCode: 200, body: '{}', order: 0 }],
    updatedAt: route.updatedAt,
  });
  assert.deepEqual((await as('GET', `/projects/${projectId}/routes`)).body, [route]);
  assert.equal((await as('GET', '/projects')).body[0].routeCount, 1);
});

test('rota completa, com códigos repetidos e a resposta escolhida ativa', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const route = await newRoute(as, id, {
    path: '/pay', method: 'POST', name: 'Pagar', delay: 5, authType: 'bearer', authValue: 'abc', headers: { 'X-A': '1' },
    responses: [{ statusCode: 200, body: 'a' }, { name: 'Sem saldo', statusCode: 402, body: 'b' }, { statusCode: 402, body: 'c' }],
    activeIndex: 2,
  });
  assert.equal(route.responses.find((r: any) => r.id === route.activeResponseId).body, 'c');
  assert.deepEqual([route.authValue, route.headers, route.responses[1].name], ['abc', { 'X-A': '1' }, 'Sem saldo']);
});

test('mesma forma no mesmo método é conflito', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const route = await newRoute(as, id, { path: '/a/:id' });
  const create = (input: object) => as('POST', `/projects/${id}/routes`, { method: 'GET', ...input });
  for (const path of ['/a/:id', '/a/:x', '/a/:x/']) {
    const { status, body } = await create({ path });
    assert.deepEqual([status, body.code], [409, 'ROUTE_EXISTS']);
  }
  assert.equal((await create({ path: '/a/:x', method: 'POST' })).status, 201);
  const other = (await create({ path: '/b' })).body;
  assert.equal((await as('PATCH', `/routes/${other.id}`, { path: '/a/:y' })).status, 409);
  assert.equal((await as('PATCH', `/routes/${route.id}`, { path: '/a/:novo' })).body.path, '/a/:novo');
  // Ao mesmo tempo, só uma entra
  const race = await Promise.all(['/r/:a', '/r/:b', '/r/:c'].map(path => create({ path })));
  assert.deepEqual(race.map(r => r.status).sort(), [201, 409, 409]);
});

test('editar muda só o que veio', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const route = await newRoute(as, id, { path: '/a', name: 'A', headers: { 'X-A': '1' } });
  const edited = (await as('PATCH', `/routes/${route.id}`, { delay: 10, responses: [] })).body;
  assert.deepEqual({ ...edited, updatedAt: 0 }, { ...route, delay: 10, updatedAt: 0 });
  assert.deepEqual((await as('PATCH', `/routes/${route.id}`, { headers: {} })).body.headers, {});
});

test('limites e proteções ao salvar', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const cases: [object, string, string?][] = [
    [{ path: 'a' }, 'path'], [{ path: '/a?b=1' }, 'path'], [{ path: `/${'a'.repeat(2048)}` }, 'path'],
    [{ method: 'TRACE' }, 'method'], [{ delay: 30_001 }, 'delay'], [{ authType: 'digest' }, 'authType'],
    [{ headers: { 'Set-Cookie': 'a=1' } }, 'headers'], [{ headers: { 'X A': '1' } }, 'headers'],
    [{ headers: { 'X-A': 'a\r\nX-B: 1' } }, 'headers'], [{ responses: [] }, 'responses'],
    [{ responses: [{ statusCode: 199, body: '' }] }, 'responses.0.statusCode'], [{ activeIndex: 1 }, 'activeIndex'],
    [{ responses: Array(51).fill({ statusCode: 200, body: '' }) }, 'responses'],
    [{ responses: [{ statusCode: 200, body: 'é'.repeat(600_000) }] }, 'responses.0.body', 'TOO_LARGE'],
  ];
  for (const [input, field, code = 'INVALID_INPUT'] of cases) {
    const { body } = await as('POST', `/projects/${id}/routes`, { method: 'GET', path: '/x', ...input });
    assert.deepEqual([body.code, body.field], [code, field]);
  }
  const big = await as('POST', `/projects/${id}/routes`, { path: '/x', extra: 'x'.repeat(3_000_000) });
  assert.deepEqual([big.status, big.body.code], [413, 'TOO_LARGE']);
  const max = await newRoute(as, id, { path: '/max', responses: [{ statusCode: 200, body: '"\n'.repeat(500_000) }] });
  assert.equal(max.responses[0].body.length, 1_000_000);
});

test('reordenar exige todas as rotas do projeto', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const ids = [];
  for (const path of ['/a', '/b', '/c']) ids.push((await newRoute(as, id, { path })).id);
  const order = (list: number[]) => as('PUT', `/projects/${id}/routes/order`, { ids: list });
  assert.equal((await order([ids[2], ids[0], ids[1]])).status, 204);
  const paths = (await as('GET', `/projects/${id}/routes`)).body.map((r: any) => r.path);
  assert.deepEqual(paths, ['/c', '/a', '/b']);
  for (const bad of [[ids[0]], [ids[0], ids[0], ids[1]], [...ids, 999]]) assert.equal((await order(bad)).status, 400);
});

test('duplicar acha um caminho livre e copia tudo', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const route = await newRoute(as, id, {
    path: '/users/:id', name: 'Ver', authType: 'basic', authValue: 'a:b',
    responses: [{ statusCode: 200, body: '1' }, { statusCode: 404, body: '2' }], activeIndex: 1,
  });
  const copies = [await as('POST', `/routes/${route.id}/duplicate`), await as('POST', `/routes/${route.id}/duplicate`)];
  assert.deepEqual(copies.map(c => [c.status, c.body.path]), [[201, '/users-copy/:id'], [201, '/users-copy-2/:id']]);
  const copy = copies[0]!.body;
  assert.deepEqual([copy.name, copy.authValue, copy.responses.length], ['Ver', 'a:b', 2]);
  assert.equal(copy.responses[1].id, copy.activeResponseId);
});

test('respostas: criar, editar e apagar', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const route = await newRoute(as, id, { path: '/a' });
  const first = route.responses[0].id;
  const last = await as('DELETE', `/responses/${first}`);
  assert.deepEqual([last.status, last.body.code], [409, 'LAST_RESPONSE']);

  const added = await as('POST', `/routes/${route.id}/responses`, { name: 'Erro', statusCode: 500, body: 'x' });
  assert.equal(added.status, 201);
  assert.deepEqual(added.body.responses.map((r: any) => [r.name, r.statusCode, r.order]), [['', 200, 0], ['Erro', 500, 1]]);
  assert.equal(added.body.activeResponseId, first);
  const second = added.body.responses[1].id;
  const edited = (await as('PATCH', `/responses/${second}`, { body: 'y' })).body;
  assert.deepEqual(edited.responses[1], { id: second, name: 'Erro', statusCode: 500, body: 'y', order: 1 });
  assert.equal(edited.updatedAt > added.body.updatedAt, true);

  const removed = (await as('DELETE', `/responses/${first}`)).body;
  assert.deepEqual([removed.activeResponseId, removed.responses.length], [second, 1]);

  for (let i = 0; i < 49; i++) await as('POST', `/routes/${route.id}/responses`, { statusCode: 200, body: '' });
  assert.equal((await as('POST', `/routes/${route.id}/responses`, { statusCode: 200, body: '' })).status, 400);
});

test('resposta entra na posição pedida, e desfazer devolve ao mesmo lugar', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const route = await newRoute(as, id, { path: '/a', responses: ['a', 'b', 'c', 'd'].map(body => ({ statusCode: 200, body })) });
  const list = (r: any) => r.responses.map((item: any) => [item.body, item.order]);
  const add = async (body: string, order?: unknown) => as('POST', `/routes/${route.id}/responses`, { statusCode: 200, body, order });

  // Apagar fecha o buraco: `order` continua sendo a posição
  await as('DELETE', `/responses/${route.responses[1].id}`);
  const [, c] = (await as('GET', `/projects/${id}/routes`)).body[0].responses;
  assert.deepEqual([c.body, c.order], ['c', 1]);
  await as('DELETE', `/responses/${c.id}`);
  const undone = (await add('c', c.order)).body;
  assert.deepEqual(list(undone), [['a', 0], ['c', 1], ['d', 2]]);
  assert.equal(undone.activeResponseId, route.activeResponseId);

  assert.deepEqual(list((await add('primeira', 0)).body), [['primeira', 0], ['a', 1], ['c', 2], ['d', 3]]);
  assert.deepEqual(list((await add('fim', 99)).body).at(-1), ['fim', 4]);
  assert.deepEqual(list((await add('último')).body).at(-1), ['último', 5]);
  for (const bad of [-1, 1.5, '0', null]) assert.equal((await add('x', bad)).body.field, 'order');
});

test('apagar duas respostas ao mesmo tempo deixa uma', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const route = await newRoute(as, id, { path: '/a', responses: [{ statusCode: 200, body: '' }, { statusCode: 500, body: '' }] });
  const results = await Promise.all(route.responses.map((r: any) => as('DELETE', `/responses/${r.id}`)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
});

test('rotas e respostas de outra conta não existem', async t => {
  const { signUp } = await startApi(t);
  const [owner, other] = [await signUp(), await signUp()];
  const { id } = await newProject(owner);
  const route = await newRoute(owner, id, { path: '/a' });
  const response = route.responses[0].id;
  for (const [method, path, body] of [
    ['GET', `/projects/${id}/routes`], ['POST', `/projects/${id}/routes`, { method: 'GET', path: '/b' }],
    ['PUT', `/projects/${id}/routes/order`, { ids: [route.id] }], ['PATCH', `/routes/${route.id}`, { path: '/b' }],
    ['DELETE', `/routes/${route.id}`], ['POST', `/routes/${route.id}/duplicate`],
    ['POST', `/routes/${route.id}/responses`, { statusCode: 200, body: '' }],
    ['PATCH', `/responses/${response}`, { body: 'x' }], ['DELETE', `/responses/${response}`],
  ] as const) assert.equal((await other(method, path, body)).status, 404, `${method} ${path}`);
  assert.deepEqual((await owner('GET', `/projects/${id}/routes`)).body, [route]);
  assert.equal((await owner('DELETE', `/routes/${route.id}`)).status, 204);
});

test('criar rota ou importar num projeto apagado no meio é 404', async t => {
  const { prisma, signUp } = await startApi(t);
  const as = await signUp();
  const { findMany } = prisma.endpoint;
  const content = JSON.stringify({ mockingbird: 1, routes: [{ method: 'GET', path: '/a' }] });
  for (const [path, body] of [['routes', { method: 'GET', path: '/a' }], ['import', { content }]] as const) {
    const project = await newProject(as);
    prisma.endpoint.findMany = (async (args: any) => {
      prisma.endpoint.findMany = findMany;
      await prisma.project.delete({ where: { id: project.id } });
      return findMany(args);
    }) as any;
    const answer = await as('POST', `/projects/${project.id}/${path}`, body);
    assert.deepEqual([answer.status, answer.body.code], [404, 'NOT_FOUND'], path);
  }
});

test('rota ou projeto apagado antes da leitura é 404, nunca resposta vazia', async t => {
  const { prisma, signUp } = await startApi(t);
  const as = await signUp();
  const { findMany } = prisma.endpoint;
  const { findMany: findResponses } = prisma.response;
  const isMissing = async (what: string, method: string, path: string, body?: unknown) => {
    const answer = await as(method, path, body);
    prisma.endpoint.findMany = findMany;
    prisma.response.findMany = findResponses;
    assert.deepEqual([answer.status, answer.body?.code], [404, 'NOT_FOUND'], what);
    assert.equal(answer.headers.get('content-disposition'), null);
  };

  for (const moment of ['antes da rota', 'antes dos corpos']) {
    const project = await newProject(as);
    const route = await newRoute(as, project.id, { path: '/a' });
    const remove = () => prisma.endpoint.deleteMany({ where: { id: route.id } });
    if (moment === 'antes da rota') prisma.endpoint.findMany = (async (args: any) => { await remove(); return findMany(args); }) as any;
    else prisma.response.findMany = (async (args: any) => { await remove(); return findResponses(args); }) as any;
    await isMissing(moment, 'PATCH', `/routes/${route.id}`, { delay: 1 });
  }
  for (const path of ['routes', 'export']) {
    const project = await newProject(as);
    await newRoute(as, project.id, { path: '/a' });
    prisma.endpoint.findMany = (async (args: any) => {
      await prisma.project.deleteMany({ where: { id: project.id } });
      return findMany(args);
    }) as any;
    await isMissing(path, 'GET', `/projects/${project.id}/${path}`);
  }
});

test('erro do banco antes do primeiro byte é 500 em JSON, não conexão cortada', async t => {
  const { prisma, signUp } = await startApi(t);
  const as = await signUp();
  const project = await newProject(as);
  await newRoute(as, project.id, { path: '/a' });
  t.mock.method(console, 'error', () => {});
  prisma.response.findMany = (async () => { throw new Error('banco'); }) as any;
  const { status, body } = await as('GET', `/projects/${project.id}/routes`);
  assert.deepEqual([status, body.code], [500, 'INTERNAL']);
});
