import assert from 'node:assert/strict';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';
import { signToken } from '../src/auth.js';
import { readConfig, type Config } from '../src/config.js';
import { createEgress } from '../src/egress.js';
import { PUBLIC_LIMITS } from '../src/limits.js';
import { ORIGIN, PASSWORD, startApi } from './helper.js';

type Person = { id: number; login: string; name: string | null };
const ana: Person = { id: 42, login: 'Ana-Dev', name: 'Ana' };

/** A API com um GitHub de mentira e um navegador que guarda os cookies. */
async function start(t: TestContext, config: Partial<Config> = {}) {
  let person = ana;
  const sent: { url: string; body: any; headers: Headers }[] = [];
  const github = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: init.body && JSON.parse(String(init.body)), headers: new Headers(init.headers) });
    // Como o GitHub: código recusado vem com status 200 e `error`
    if (url.endsWith('access_token')) return Response.json(sent.at(-1)!.body.code === 'bom' ? { access_token: 'tok' } : { error: 'bad_verification_code' });
    return Response.json({ ...person, email: 'nao-guardar@exemplo.test' });
  }) as typeof fetch;
  const api = await startApi(t, {
    signIn: { siteUrl: ORIGIN, apiUrl: `${ORIGIN}/api`, providers: { github: { clientId: 'cid', clientSecret: 'sec' } }, fetch: github }, ...config,
  });

  const browser = () => {
    const jar = new Map<string, string>();
    const go = async (method: string, path: string, { body, token }: { body?: unknown; token?: string } = {}) => {
      const res = await fetch(api.url + path, {
        method, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body),
        headers: {
          Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
          ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }),
        },
      });
      for (const line of res.headers.getSetCookie()) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!;
        if (value) jar.set(name!, value); else jar.delete(name!);
      }
      const text = await res.text();
      return { status: res.status, headers: res.headers, location: res.headers.get('location') ?? '', body: text.startsWith('{') ? JSON.parse(text) : undefined };
    };
    const back = (authorizeUrl: string, code = 'bom') =>
      go('GET', `/auth/github/callback?code=${code}&state=${new URL(authorizeUrl).searchParams.get('state')}`);
    const enter = async () => {
      const { location } = await back((await go('GET', '/auth/github')).location);
      return { ...(await go('POST', '/auth/session')), location };
    };
    return { jar, go, back, enter };
  };
  return { ...api, sent, browser, as(next: Person) { person = next; } };
}

const ago = (seconds: number) => Math.floor(Date.now() / 1000) - seconds;

test('entrar pelo GitHub cria a conta uma vez, sem guardar e-mail nem token', async t => {
  const { browser, prisma, sent } = await start(t);
  const { go, back } = browser();
  const asked = await go('GET', '/auth/github');
  assert.equal(asked.status, 302);
  const url = new URL(asked.location);
  assert.equal(url.origin + url.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(url.searchParams.get('redirect_uri'), `${ORIGIN}/api/auth/github/callback`);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  const returned = await back(asked.location);
  assert.equal(returned.location, `${ORIGIN}/auth`);
  const session = await go('POST', '/auth/session');
  assert.deepEqual(session.body.user, { id: 1, login: 'ana-dev', name: 'Ana' });
  assert.equal((await go('GET', '/me', { token: session.body.token })).status, 200);
  assert.deepEqual((await go('GET', '/me/access', { token: session.body.token })).body, { password: false, identities: [{ provider: 'github', label: 'Ana-Dev' }] });
  assert.equal(sent[1]!.headers.get('authorization'), 'Bearer tok');

  // Mudou de nome lá: continua a mesma conta
  const again = await browser().enter();
  assert.equal(again.body.user.id, 1);
  assert.equal(await prisma.user.count(), 1);
  assert.doesNotMatch(JSON.stringify(await prisma.user.findMany({ include: { identities: true } })), /exemplo\.test|"tok"/);
});

test('os cookies ficam longe dos mocks e dos scripts', async t => {
  const { browser } = await start(t, { signIn: { siteUrl: 'https://a.test', apiUrl: 'https://a.test/api', providers: { github: { clientId: 'c', clientSecret: 's' } } } });
  const [cookie] = (await browser().go('GET', '/auth/github')).headers.getSetCookie();
  for (const part of ['Path=/api/auth', 'HttpOnly', 'Secure', 'SameSite=Lax']) assert.ok(cookie!.includes(part), part);
});

test('a volta só vale no navegador que pediu, uma vez, e com um código bom', async t => {
  const { browser, prisma, sent } = await start(t);
  const victim = browser();
  const attacker = browser();
  const { location } = await attacker.go('GET', '/auth/github');
  assert.equal((await victim.back(location)).location, `${ORIGIN}/auth?error=SIGN_IN_FAILED`);
  await victim.go('GET', '/auth/github');
  assert.equal((await victim.back(location)).location, `${ORIGIN}/auth?error=SIGN_IN_FAILED`);
  assert.equal(sent.length, 0);
  assert.equal((await attacker.back(location, 'ruim')).location, `${ORIGIN}/auth?error=SIGN_IN_FAILED`);
  assert.equal((await attacker.back(location)).location, `${ORIGIN}/auth?error=SIGN_IN_FAILED`);
  assert.equal((await victim.go('POST', '/auth/session')).body.code, 'SIGN_IN_FAILED');
  assert.equal(await prisma.user.count(), 0);
  // O cookie de um passo não serve no outro
  await victim.go('GET', '/auth/github');
  victim.jar.set('mockingbird_entry', victim.jar.get('mockingbird_asked')!);
  assert.equal((await victim.go('POST', '/auth/session')).status, 400);
  assert.equal((await victim.go('GET', '/me', { token: victim.jar.get('mockingbird_asked') })).status, 401);
});

test('desistir no GitHub volta sem erro', async t => {
  const { browser } = await start(t);
  const { go } = browser();
  const { location } = await go('GET', '/auth/github');
  const back = await go('GET', `/auth/github/callback?error=access_denied&state=${new URL(location).searchParams.get('state')}`);
  assert.equal(back.location, `${ORIGIN}/login`);
});

test('nome já usado aqui vira outra conta, e a senha da outra não abre', async t => {
  const { browser, call } = await start(t);
  await call('POST', '/register', { login: 'ana-dev', name: 'Outra', password: PASSWORD });
  const { body } = await browser().enter();
  assert.deepEqual(body.user, { id: 2, login: 'ana-dev-2', name: 'Ana' });
  assert.equal((await call('POST', '/login', { login: 'ana-dev-2', password: 'qualquer' })).body.code, 'INVALID_CREDENTIALS');
});

test('cadastro fechado e teto de contas valem também para o GitHub, mas quem já tem conta entra', async t => {
  const full = await start(t, { limits: PUBLIC_LIMITS, maxAccounts: 1 });
  assert.equal((await full.browser().enter()).location, `${ORIGIN}/auth`);
  full.as({ id: 7, login: 'bia', name: null });
  assert.equal((await full.browser().enter()).location, `${ORIGIN}/auth?error=REGISTRATION_CLOSED`);
  full.as(ana);
  assert.equal((await full.browser().enter()).status, 200);
  const closed = await start(t, { registrationOpen: false });
  assert.equal((await closed.browser().enter()).location, `${ORIGIN}/auth?error=REGISTRATION_CLOSED`);
});

test('conectar pede a senha; depois os dois jeitos entram na mesma conta', async t => {
  const { browser, call } = await start(t);
  const { token } = (await call('POST', '/register', { login: 'dona', name: 'Dona', password: PASSWORD })).body;
  const { go, back } = browser();
  const ask = (password?: string) => go('POST', '/me/identities/github', { token, body: { password } });
  assert.equal((await ask()).body.field, 'password');
  assert.equal((await ask('errada')).body.code, 'WRONG_PASSWORD');
  assert.equal((await back((await ask(PASSWORD)).body.url)).location, `${ORIGIN}/account?linked=github`);
  assert.equal((await browser().enter()).body.user.login, 'dona');

  // O mesmo GitHub não entra em duas contas
  const other = (await call('POST', '/register', { login: 'outra', name: 'Outra', password: PASSWORD })).body.token;
  const url = (await go('POST', '/me/identities/github', { token: other, body: { password: PASSWORD } })).body.url;
  assert.equal((await back(url)).location, `${ORIGIN}/account?error=IDENTITY_TAKEN`);

  assert.equal((await go('DELETE', '/me/identities/github', { token, body: {} })).status, 400);
  assert.equal((await go('DELETE', '/me/identities/github', { token, body: { password: PASSWORD } })).status, 204);
  assert.deepEqual((await go('GET', '/me/access', { token })).body, { password: true, identities: [] });
});

test('sem senha, o que é sério exige ter entrado há pouco, e mudar o nome não renova isso', async t => {
  const { browser, prisma } = await start(t);
  const { go, enter } = browser();
  const { body: { token: fresh } } = await enter();
  assert.equal((await go('DELETE', '/me/identities/github', { token: fresh, body: {} })).body.code, 'LAST_ACCESS');

  const old = signToken(await prisma.user.findUniqueOrThrow({ where: { id: 1 } }), 'segredo', ago(3600));
  const renewed = (await go('PUT', '/me', { token: old, body: { name: 'Ana B' } })).body.token;
  for (const token of [old, renewed]) {
    assert.equal((await go('PUT', '/me', { token, body: { newPassword: PASSWORD } })).body.code, 'SIGN_IN_AGAIN');
    assert.equal((await go('DELETE', '/me', { token })).body.code, 'SIGN_IN_AGAIN');
    assert.equal((await go('POST', '/me/identities/github', { token })).body.code, 'SIGN_IN_AGAIN');
  }
  const { token } = (await go('PUT', '/me', { token: fresh, body: { newPassword: PASSWORD } })).body;
  assert.equal((await go('GET', '/me', { token: old })).status, 401);
  assert.equal((await go('POST', '/login', { body: { login: 'ana-dev', password: PASSWORD } })).status, 200);
  assert.equal((await go('DELETE', '/me/identities/github', { token, body: { password: PASSWORD } })).status, 204);
});

test('excluir a conta solta o GitHub para uma nova', async t => {
  const { browser, prisma } = await start(t);
  const { token } = (await browser().enter()).body;
  assert.equal((await browser().go('DELETE', '/me', { token })).status, 204);
  assert.equal(await prisma.identity.count(), 0);
  assert.equal((await browser().enter()).status, 200);
});

test('sem as chaves nada aparece; com uma só, o servidor avisa', async t => {
  const { call } = await startApi(t);
  assert.equal((await call('GET', '/auth/github')).status, 401);
  assert.deepEqual((await call('GET', '/config')).body, { registrationOpen: true });
  const env = { JWT_SECRET: 'x', ALLOWED_ORIGINS: 'https://a.test, http://a.test' };
  assert.equal(readConfig({ ...env, GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '' }).signIn, undefined);
  assert.throws(() => readConfig({ ...env, GITHUB_CLIENT_ID: 'a' }), /GITHUB_CLIENT_SECRET/);
  const { signIn } = readConfig({ ...env, GITHUB_CLIENT_ID: 'a', GITHUB_CLIENT_SECRET: 'b' });
  assert.deepEqual([signIn!.siteUrl, signIn!.apiUrl], ['https://a.test', 'https://a.test/api']);
  const on = await start(t);
  assert.deepEqual((await on.call('GET', '/config')).body.providers, ['github']);
  assert.equal((await on.call('GET', '/auth/constructor')).status, 404);
});

test('a saída restrita só abre para o GitHub, na porta 443', async t => {
  const target = net.createServer(socket => socket.end('oi')).listen(0, '127.0.0.1');
  const asked: string[] = [];
  const egress = createEgress(host => { asked.push(host); return net.connect((target.address() as AddressInfo).port, '127.0.0.1'); }).listen(0, '127.0.0.1');
  await new Promise(resolve => egress.once('listening', resolve));
  t.after(() => { target.close(); egress.close(); });
  const open = (path: string) => new Promise<number>((resolve, reject) => {
    const req = http.request({ port: (egress.address() as AddressInfo).port, host: '127.0.0.1', method: 'CONNECT', path });
    req.on('connect', (res, socket) => { socket.destroy(); resolve(res.statusCode!); }).on('error', reject).end();
  });
  for (const path of ['192.168.0.1:443', 'github.com:22', 'github.com.mal.test:443', 'gist.github.com:443', 'localhost:443']) assert.equal(await open(path), 403, path);
  assert.deepEqual(asked, []);
  assert.equal(await open('api.github.com:443'), 200);
  assert.deepEqual(asked, ['api.github.com']);
});
