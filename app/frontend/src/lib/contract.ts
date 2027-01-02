/** O contrato da API, como em docs/refazer/ESPECIFICACAO.md. */

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const
export type Method = (typeof METHODS)[number]
export type AuthType = 'none' | 'bearer' | 'basic'

export type User = { id: number; login: string; name: string }
export type Session = { token: string; user: User }

/** `publicMode`: servidor aberto, com limites por conta e página de privacidade. */
export type ServerConfig = { registrationOpen: boolean; publicMode?: boolean; contactUrl?: string | null; providers?: ProviderName[] }

/** Serviços de fora com que dá para entrar, quando o servidor os configura. */
export type ProviderName = 'github'
export const PROVIDER_LABEL: Record<ProviderName, string> = { github: 'GitHub' }
/** Como a pessoa entra na conta. */
export type Access = { password: boolean; identities: { provider: ProviderName; label: string }[] }

export type Project = {
  id: number
  name: string
  description: string | null
  token: string
  createdAt: string
  updatedAt: string
}
export type ProjectSummary = Project & { routeCount: number; callCount24h: number; lastCallAt: string | null }

export type MockResponse = { id: number; name: string; statusCode: number; body: string; order: number }
export type ResponseInput = { name?: string; statusCode: number; body: string }

export type Route = {
  id: number
  projectId: number
  name: string
  method: Method
  path: string
  delay: number
  authType: AuthType
  authValue: string
  headers: Record<string, string>
  order: number
  activeResponseId: number
  responses: MockResponse[]
  updatedAt: string
}
export type RoutePatch = Partial<Pick<Route, 'method' | 'path' | 'name' | 'delay' | 'authType' | 'authValue' | 'headers'>>
export type RouteInput = RoutePatch & Pick<Route, 'method' | 'path'> & { responses?: ResponseInput[]; activeIndex?: number }

export type Call = {
  id: number
  routeId: number | null
  method: string
  path: string
  query: string
  requestHeaders: Record<string, string>
  requestBody: string | null
  requestTruncated: boolean
  statusCode: number
  responseBody: string | null
  responseTruncated: boolean
  durationMs: number
  createdAt: string
}
export type CallPage = { calls: Call[]; hasMore: boolean }

export type SkipReason = 'ROUTE_EXISTS' | 'UNSUPPORTED_METHOD' | 'INVALID_ROUTE'
export type ImportResult = { project: Project; created: number; skipped: { method: string; path: string; reason: SkipReason }[] }

/** Os códigos do servidor e o do site para quando não houve resposta. */
export type ErrorCode =
  | 'INVALID_INPUT' | 'UNAUTHORIZED' | 'INVALID_CREDENTIALS' | 'FORBIDDEN_ORIGIN' | 'REGISTRATION_CLOSED'
  | 'NOT_FOUND' | 'ROUTE_EXISTS' | 'LOGIN_TAKEN' | 'WRONG_PASSWORD' | 'LAST_RESPONSE' | 'TOO_LARGE'
  | 'LIMIT_REACHED' | 'RATE_LIMITED' | 'INVALID_IMPORT' | 'INTERNAL' | 'NO_ANSWER'
  | 'SIGN_IN_FAILED' | 'SIGN_IN_AGAIN' | 'LAST_ACCESS' | 'IDENTITY_TAKEN'

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024
/** O servidor guarda as últimas 500 chamadas de cada projeto. */
export const MAX_CALLS = 500
