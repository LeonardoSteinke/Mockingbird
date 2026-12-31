import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import { PASSWORD, startApi } from './helper.js';

const account = { login: ' Ana ', name: 'Ana', password: PASSWORD };

test('cadastro já entra, e o login não diferencia maiúsculas', async t => {
  const { call } = await startApi(t);
  const created = await call('POST', '/register', account);
  assert.equal(created.status, 201);
  assert.deepEqual(created.body.user, { id: 1, login: 'ana', name: 'Ana' });
  assert.deepEqual((await call('GET', '/me', undefined, created.body.token)).body, created.body.user);

  const again = await call('POST', '/register', account);
  assert.deepEqual([again.status, again.body.code, again.body.field], [409, 'LOGIN_TAKEN', 'login']);
  assert.equal((await call('POST', '/login', { login: 'ANA', password: PASSWORD })).status, 200);
  const wrong = await call('POST', '/login', { login: 'ana', password: 'errada' });
  assert.deepEqual([wrong.status, wrong.body.code], [401, 'INVALID_CREDENTIALS']);
});

test('cadastro fechado recusa contas', async t => {
  const { call } = await startApi(t, { registrationOpen: false });
  assert.deepEqual((await call('GET', '/config')).body, { registrationOpen: false });
  const { status, body } = await call('POST', '/register', account);
  assert.deepEqual([status, body.code], [403, 'REGISTRATION_CLOSED']);
});

test('entrada inválida aponta o campo', async t => {
  const { call } = await startApi(t);
  const short = await call('POST', '/register', { ...account, password: 'curta' });
  assert.deepEqual([short.status, short.body.code, short.body.field], [400, 'INVALID_INPUT', 'password']);
  assert.equal((await call('POST', '/login')).body.code, 'INVALID_INPUT');
  assert.equal((await call('POST', '/login', { login: 'a\0', password: 'x' })).body.field, 'login');
});

test('muitas tentativas de login são barradas, e acertar não apaga as erradas', async t => {
  const { call } = await startApi(t);
  await call('POST', '/register', account);
  const attempt = (password: string) => call('POST', '/login', { login: 'ana', password });
  for (let i = 0; i < 9; i++) await attempt('errada');
  assert.equal((await attempt(PASSWORD)).status, 200);
  assert.equal((await attempt('errada')).status, 401);
  const blocked = await attempt(PASSWORD);
  assert.deepEqual([blocked.status, blocked.body.code], [429, 'RATE_LIMITED']);
});

test('acertar a senha não gasta tentativas', async t => {
  const { call } = await startApi(t);
  await call('POST', '/register', account);
  for (let i = 0; i < 12; i++)
    assert.equal((await call('POST', '/login', { login: 'ana', password: PASSWORD })).status, 200);
});

test('senha nova cabe inteira no bcrypt: até 72 bytes', async t => {
  const { call } = await startApi(t);
  const register = (login: string, password: string) => call('POST', '/register', { ...account, login, password });
  assert.equal((await register('justa', 'x'.repeat(72))).status, 201);
  assert.equal((await register('longa', 'x'.repeat(73))).body.field, 'password');
  assert.equal((await register('acento', 'é'.repeat(37))).body.field, 'password');
});

test('nome e senha mudam; a senha exige a atual', async t => {
  const { call } = await startApi(t);
  const { token } = (await call('POST', '/register', account)).body;
  const put = (body: unknown) => call('PUT', '/me', body, token);
  assert.equal((await put({ name: 'Ana Maria' })).body.user.name, 'Ana Maria');
  assert.equal((await put({ newPassword: 'outra-senha-longa' })).body.field, 'currentPassword');
  const wrong = await put({ currentPassword: 'errada', newPassword: 'outra-senha-longa' });
  assert.deepEqual([wrong.status, wrong.body.code], [400, 'WRONG_PASSWORD']);
  assert.equal((await put({ currentPassword: PASSWORD, newPassword: 'outra-senha-longa' })).status, 200);
  assert.equal((await call('POST', '/login', { login: 'ana', password: PASSWORD })).status, 401);
  assert.equal((await call('POST', '/login', { login: 'ana', password: 'outra-senha-longa' })).status, 200);
});

test('sessão ausente, forjada ou de conta inexistente não vale', async t => {
  const { call } = await startApi(t);
  for (const token of [undefined, 'lixo', jwt.sign({ id: 1 }, 'outro'), jwt.sign({ id: 99 }, 'segredo'),
    jwt.sign({ id: 1 }, '', { algorithm: 'none' })]) {
    const { status, body } = await call('GET', '/me', undefined, token);
    assert.deepEqual([status, body.code], [401, 'UNAUTHORIZED']);
  }
});

test('trocar a senha encerra as outras sessões e a transmissão delas; mudar o nome não', async t => {
  const { call, url } = await startApi(t);
  const first = (await call('POST', '/register', account)).body.token;
  const other = (await call('POST', '/login', { login: 'ana', password: PASSWORD })).body.token;
  const { id } = (await call('POST', '/projects', { name: 'Loja' }, other)).body;
  const stream = await fetch(`${url}/projects/${id}/calls/stream`, { headers: { Authorization: `Bearer ${other}` } });
  const reader = stream.body!.getReader();
  await reader.read();

  const renamed = (await call('PUT', '/me', { name: 'Ana Maria' }, first)).body.token;
  for (const token of [first, other, renamed]) assert.equal((await call('GET', '/me', undefined, token)).status, 200);

  const changed = await call('PUT', '/me', { currentPassword: PASSWORD, newPassword: 'outra-senha-longa' }, first);
  assert.equal((await call('GET', '/me', undefined, changed.body.token)).status, 200);
  for (const token of [first, other, renamed]) {
    const { status, body } = await call('GET', '/me', undefined, token);
    assert.deepEqual([status, body.code], [401, 'UNAUTHORIZED']);
  }
  const end = await Promise.race([reader.read(), new Promise<{ done: string }>(resolve => setTimeout(resolve, 1000, { done: 'aberta' }))]);
  assert.equal(end.done, true);
  const payload = jwt.decode(changed.body.token) as jwt.JwtPayload;
  assert.equal(String(payload.session).length, 16);
});

test('token de antes desta versão, sem a marca da senha, pede novo login', async t => {
  const { call } = await startApi(t);
  await call('POST', '/register', account);
  const old = jwt.sign({ id: 1, login: 'ana', name: 'Ana' }, 'segredo', { algorithm: 'HS256', expiresIn: '7d' });
  assert.equal((await call('GET', '/me', undefined, old)).status, 401);
});
