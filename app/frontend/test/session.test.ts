import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

const saved = new Map<string, string>()
const storage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => { saved.set(key, value) },
  removeItem: (key: string) => { saved.delete(key) },
}
Object.assign(globalThis, { localStorage: storage })
saved.set('token', 'antigo.jwt.x')
saved.set('user', '{"id":7,"login":"ana","name":"Ana"}')

const { api, ApiError, mockAddress } = await import('../src/lib/api')
const { expired, holdAccount, onAccountLeft, session } = await import('../src/lib/session')

const realFetch = globalThis.fetch
let requests: { url: string; init: RequestInit }[] = []
const answer = (make: () => Response) => {
  globalThis.fetch = (async (url: string, init: RequestInit) => { requests.push({ url, init }); return make() }) as typeof fetch
}
const failure = async (promise: Promise<unknown>) => {
  const error = await promise.then(() => null, e => e)
  assert.ok(error instanceof ApiError)
  return error
}
beforeEach(() => { requests = [] })
afterEach(() => { globalThis.fetch = realFetch })

test('a sessão guardada pela versão anterior continua valendo', async () => {
  assert.deepEqual(session.get(), { token: 'antigo.jwt.x', user: { id: 7, login: 'ana', name: 'Ana' } })
  answer(() => Response.json([]))
  await api.projects()
  assert.equal(new Headers(requests[0]!.init.headers).get('Authorization'), 'Bearer antigo.jwt.x')
})

test('erro da API vem com código e campo', async () => {
  answer(() => Response.json({ error: 'path: bad', code: 'INVALID_INPUT', field: 'path' }, { status: 400 }))
  const error = await failure(api.createRoute(1, { method: 'GET', path: 'x' }))
  assert.deepEqual([error.code, error.field], ['INVALID_INPUT', 'path'])
})

test('resposta de proxy, código desconhecido e queda viram códigos do site', async () => {
  answer(() => new Response('<h1>Bad Gateway</h1>', { status: 502 }))
  assert.equal((await failure(api.projects())).code, 'NO_ANSWER')
  answer(() => new Response('<h1>Too Large</h1>', { status: 413 }))
  assert.equal((await failure(api.importProject('x'))).code, 'TOO_LARGE')
  answer(() => Response.json({ code: 'toString' }, { status: 500 }))
  assert.equal((await failure(api.projects())).code, 'INTERNAL')
  answer(() => new Response('<!doctype html>', { status: 200 }))
  assert.equal((await failure(api.projects())).code, 'INTERNAL')
  answer(() => { throw new TypeError('fetch failed') })
  assert.equal((await failure(api.projects())).code, 'NO_ANSWER')
})

test('senha errada ao entrar não mexe na sessão', async () => {
  answer(() => Response.json({ error: 'x', code: 'INVALID_CREDENTIALS' }, { status: 401 }))
  assert.equal((await failure(api.login({ login: 'a', password: 'b' }))).code, 'INVALID_CREDENTIALS')
  assert.ok(session.get())
  assert.equal(expired.get(), false)
})

test('401 atrasado de um token antigo não derruba a sessão nova', () => {
  session.start({ token: 'novo', user: { id: 7, login: 'ana', name: 'Ana' } })
  session.expire('antigo.jwt.x')
  assert.equal(session.get()?.token, 'novo')
})

test('401 encerra a sessão e limpa o navegador', async () => {
  answer(() => Response.json({ error: 'x', code: 'UNAUTHORIZED' }, { status: 401 }))
  await failure(api.projects())
  assert.equal(session.get(), null)
  assert.equal(expired.get(), true)
  assert.equal(saved.size, 0)
})

test('endereço do mock é absoluto e protege o token', () => {
  assert.equal(mockAddress('a b/c'), 'http://localhost:3000/mock/a%20b%2Fc')
})

test('resposta atrasada não ressuscita a sessão nem entra na conta seguinte', () => {
  const ana = { token: 'ana.1', user: { id: 7, login: 'ana', name: 'Ana' } }
  const bia = { token: 'bia.1', user: { id: 8, login: 'bia', name: 'Bia' } }
  session.start(ana)
  assert.equal(session.renew('ana.1', { ...ana, token: 'ana.2' }), true)
  session.end()
  assert.equal(session.renew('ana.2', ana), false)
  assert.equal(session.get(), null)
  session.start(bia)
  assert.equal(session.renew('ana.2', ana), false)
  assert.equal(session.get()?.token, 'bia.1')
})

test('avisa quando a conta sai ou muda, e não quando só o token muda', () => {
  const ana = { token: 'ana.1', user: { id: 7, login: 'ana', name: 'Ana' } }
  session.start(ana)
  let left = 0
  onAccountLeft(() => { left++ })
  const still = holdAccount()
  session.start({ ...ana, token: 'ana.2' })
  assert.deepEqual([left, still()], [0, true])
  session.start({ token: 'bia.1', user: { id: 8, login: 'bia', name: 'Bia' } })
  assert.deepEqual([left, still()], [1, false])
  session.end()
  assert.equal(left, 2)
})
