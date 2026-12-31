import assert from 'node:assert/strict';
import test from 'node:test';
import { newProject, newRoute, startApi } from './helper.js';

test('uma chamada troca a resposta ativa', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const route = await newRoute(as, id, { path: '/a', responses: [{ statusCode: 200, body: '1' }, { statusCode: 200, body: '2' }] });
  const [, second] = route.responses;
  const { status, body } = await as('PUT', `/routes/${route.id}/active`, { responseId: second.id });
  assert.deepEqual([status, body.activeResponseId], [200, second.id]);
});

test('só vale resposta da própria rota, na própria conta', async t => {
  const { signUp } = await startApi(t);
  const [as, other] = [await signUp(), await signUp()];
  const { id } = await newProject(as);
  const a = await newRoute(as, id, { path: '/a' });
  const b = await newRoute(as, id, { path: '/b' });
  assert.equal((await as('PUT', `/routes/${a.id}/active`, { responseId: b.activeResponseId })).status, 404);
  assert.equal((await other('PUT', `/routes/${a.id}/active`, { responseId: a.activeResponseId })).status, 404);
  assert.equal((await as('PUT', `/routes/${a.id}/active`, {})).body.field, 'responseId');
});
