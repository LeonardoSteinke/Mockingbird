import type {
  Access, CallPage, ErrorCode, ImportResult, MockResponse, Project, ProjectSummary, ProviderName, ResponseInput, Route, RouteInput, RoutePatch, ServerConfig, Session, User,
} from './contract'
import { session } from './session'

const BASE = (import.meta.env?.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '')

/** Endereço completo dos mocks do projeto, que não muda entre versões. */
export function mockAddress(projectToken: string): string {
  const base = new URL(BASE, globalThis.location?.origin ?? 'http://localhost').toString().replace(/\/+$/, '')
  return `${base}/mock/${encodeURIComponent(projectToken)}`
}

export class ApiError extends Error {
  readonly code: ErrorCode
  readonly field: string | undefined
  constructor(code: ErrorCode, message: string = code, field?: string) {
    super(message)
    this.code = code
    this.field = field
  }
}

const KNOWN: Record<ErrorCode, true> = {
  INVALID_INPUT: true, UNAUTHORIZED: true, INVALID_CREDENTIALS: true, FORBIDDEN_ORIGIN: true, REGISTRATION_CLOSED: true,
  NOT_FOUND: true, ROUTE_EXISTS: true, LOGIN_TAKEN: true, WRONG_PASSWORD: true, LAST_RESPONSE: true, TOO_LARGE: true,
  LIMIT_REACHED: true, RATE_LIMITED: true, INVALID_IMPORT: true, INTERNAL: true, NO_ANSWER: true,
  SIGN_IN_FAILED: true, SIGN_IN_AGAIN: true, LAST_ACCESS: true, IDENTITY_TAKEN: true,
}
export const isErrorCode = (code: unknown): code is ErrorCode => typeof code === 'string' && Object.hasOwn(KNOWN, code)

/** Sem corpo no formato da API, quem respondeu foi um proxy no caminho. */
const BY_STATUS: Record<number, ErrorCode | undefined> = {
  401: 'UNAUTHORIZED', 413: 'TOO_LARGE', 429: 'RATE_LIMITED', 502: 'NO_ANSWER', 503: 'NO_ANSWER', 504: 'NO_ANSWER',
}

export async function readError(res: Response): Promise<ApiError> {
  const data = await res.json().catch(() => null) as { error?: unknown; code?: unknown; field?: unknown } | null
  const code = isErrorCode(data?.code) ? data.code : BY_STATUS[res.status] ?? 'INTERNAL'
  return new ApiError(code, String(data?.error ?? res.status), typeof data?.field === 'string' ? data.field : undefined)
}

type Options = { signal?: AbortSignal; timeoutMs?: number }

/** Chamada autenticada. Um 401 daqui encerra a sessão; o de um mock nem passa por aqui. */
export async function send(method: string, path: string, body?: unknown, { signal, timeoutMs = 20_000 }: Options = {}): Promise<Response> {
  const token = session.get()?.token
  const timeout = timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined
  let res: Response
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal && timeout ? AbortSignal.any([signal, timeout]) : signal ?? timeout,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError('NO_ANSWER')
  }
  if (res.ok) return res
  const error = await readError(res)
  if (error.code === 'UNAUTHORIZED') session.expire(token)
  throw error
}

async function request<T>(method: string, path: string, body?: unknown, options?: Options): Promise<T> {
  const res = await send(method, path, body, options)
  if (res.status === 204) return undefined as T
  try {
    return await res.json() as T
  } catch (error) {
    if (options?.signal?.aborted) throw error
    throw new ApiError(error instanceof SyntaxError ? 'INTERNAL' : 'NO_ANSWER')
  }
}

/** O navegador vai até aqui, e o servidor o leva ao serviço. */
export const signInAddress = (provider: ProviderName) => `${BASE}/auth/${provider}`

const SLOW = { timeoutMs: 120_000 }

export const api = {
  config: (signal?: AbortSignal) => request<ServerConfig>('GET', '/config', undefined, { signal }),
  register: (input: { login: string; name: string; password: string }) => request<Session>('POST', '/register', input),
  login: (input: { login: string; password: string }) => request<Session>('POST', '/login', input),
  me: () => request<User>('GET', '/me'),
  updateMe: (input: { name?: string; currentPassword?: string; newPassword?: string }) => request<Session>('PUT', '/me', input),
  deleteMe: (password?: string) => request<void>('DELETE', '/me', { password }),
  finishSignIn: () => request<Session>('POST', '/auth/session'),
  access: (signal?: AbortSignal) => request<Access>('GET', '/me/access', undefined, { signal }),
  connect: (provider: ProviderName, password?: string) => request<{ url: string }>('POST', `/me/identities/${provider}`, { password }),
  disconnect: (provider: ProviderName, password?: string) => request<void>('DELETE', `/me/identities/${provider}`, { password }),

  projects: (signal?: AbortSignal) => request<ProjectSummary[]>('GET', '/projects', undefined, { signal }),
  project: (id: number, signal?: AbortSignal) => request<Project>('GET', `/projects/${id}`, undefined, { signal }),
  createProject: (input: { name: string; description?: string | null }) => request<Project>('POST', '/projects', input),
  updateProject: (id: number, input: { name?: string; description?: string | null }) => request<Project>('PUT', `/projects/${id}`, input),
  deleteProject: (id: number) => request<void>('DELETE', `/projects/${id}`),
  rotateToken: (id: number) => request<Project>('POST', `/projects/${id}/rotate-token`),
  exportProject: (id: number) => send('GET', `/projects/${id}/export`, undefined, SLOW),
  importProject: (content: string) => request<ImportResult>('POST', '/projects/import', { content }, SLOW),
  importRoutes: (id: number, content: string) => request<ImportResult>('POST', `/projects/${id}/import`, { content }, SLOW),

  routes: (projectId: number, signal?: AbortSignal) => request<Route[]>('GET', `/projects/${projectId}/routes`, undefined, { signal }),
  createRoute: (projectId: number, input: RouteInput) => request<Route>('POST', `/projects/${projectId}/routes`, input),
  orderRoutes: (projectId: number, ids: number[]) => request<void>('PUT', `/projects/${projectId}/routes/order`, { ids }),
  updateRoute: (id: number, input: RoutePatch) => request<Route>('PATCH', `/routes/${id}`, input),
  deleteRoute: (id: number) => request<void>('DELETE', `/routes/${id}`),
  duplicateRoute: (id: number) => request<Route>('POST', `/routes/${id}/duplicate`),
  activate: (id: number, responseId: number) => request<Route>('PUT', `/routes/${id}/active`, { responseId }),
  createResponse: (id: number, input: ResponseInput & { order?: number }) => request<Route>('POST', `/routes/${id}/responses`, input),
  updateResponse: (id: number, input: Partial<Pick<MockResponse, 'name' | 'statusCode' | 'body'>>) => request<Route>('PATCH', `/responses/${id}`, input),
  deleteResponse: (id: number) => request<Route>('DELETE', `/responses/${id}`),

  calls: (projectId: number, query: { before?: number; routeId?: number; limit?: number }, signal?: AbortSignal) => {
    const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]))
    return request<CallPage>('GET', `/projects/${projectId}/calls?${params}`, undefined, { signal })
  },
  clearCalls: (projectId: number) => request<void>('DELETE', `/projects/${projectId}/calls`),
  callStream: (projectId: number, signal: AbortSignal) => send('GET', `/projects/${projectId}/calls/stream`, undefined, { signal, timeoutMs: 0 }),
}
