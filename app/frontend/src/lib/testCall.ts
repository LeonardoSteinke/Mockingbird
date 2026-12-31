import { api } from './api'
import type { Call, Route } from './contract'
import { buildRequest, emptyInput, missingParams, type TestInput } from './mockRequest'
import { activeOf } from './routes'
import { createStore } from './store'

export type TestResult =
  | { kind: 'answer'; statusCode: number; name: string | null; ms: number; body: string }
  | { kind: 'redirect'; ms: number }
  | { kind: 'failed' }
export type Test = { input: TestInput; running: boolean; result: TestResult | null }

/** O que foi preenchido em cada rota continua ali ao trocar de aba ou de rota. */
export const tests = createStore<Readonly<Record<number, Test>>>({})
export const testOf = (all: Readonly<Record<number, Test>>, route: Route): Test => all[route.id] ?? { input: emptyInput(route.method), running: false, result: null }
const update = (route: Route, part: Partial<Test>) => tests.set({ ...tests.get(), [route.id]: { ...testOf(tests.get(), route), ...part } })
export const setInput = (route: Route, part: Partial<TestInput>) => update(route, { input: { ...testOf(tests.get(), route).input, ...part } })

const isRedirect = (status: number) => [301, 302, 303, 307, 308].includes(status)
const newestCall = async (route: Route): Promise<Call | undefined> => (await api.calls(route.projectId, { routeId: route.id, limit: 1 })).calls[0]

/** O navegador esconde código e corpo de um redirecionamento; o registro da chamada tem os dois. */
async function findRedirect(route: Route, since: number): Promise<Call | undefined> {
  for (let attempt = 0; attempt < 8; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 100 + attempt * 50))
    const call = await newestCall(route)
    if (call && call.id > since) return call
  }
  return undefined
}

/**
 * Chama o mock de verdade, fora do cliente da API: não leva a sessão, e um 401
 * daqui é resultado do teste.
 */
export async function runTest(address: string, route: Route): Promise<void> {
  const { input, running } = testOf(tests.get(), route)
  if (running || missingParams(route, input).length) return
  const active = activeOf(route)
  update(route, { running: true })
  const request = buildRequest(address, route, input)
  const nameFor = (statusCode: number) => (statusCode === active.statusCode ? active.name : null)
  let result: TestResult
  try {
    const since = isRedirect(active.statusCode) ? (await newestCall(route).catch(() => undefined))?.id ?? 0 : 0
    const started = performance.now()
    const res = await fetch(request.url, {
      method: request.method, headers: request.headers, body: request.body,
      redirect: 'manual', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(60_000),
    })
    const body = await res.text()
    const ms = Math.round(performance.now() - started)
    if (res.type === 'opaqueredirect') {
      const call = await findRedirect(route, since).catch(() => undefined)
      result = call ? { kind: 'answer', statusCode: call.statusCode, name: nameFor(call.statusCode), ms, body: call.responseBody ?? '' } : { kind: 'redirect', ms }
    } else {
      result = { kind: 'answer', statusCode: res.status, name: nameFor(res.status), ms, body }
    }
  } catch {
    result = { kind: 'failed' }
  }
  update(route, { running: false, result })
}
