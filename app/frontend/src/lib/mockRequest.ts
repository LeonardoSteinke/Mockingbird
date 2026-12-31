import type { Method, Route } from './contract'
import { fillPath, paramsOf } from './paths'

export type TestInput = { params: Record<string, string>; query: string; body: string }
export type MockRequest = { method: Method; url: string; headers: Record<string, string>; basic?: string; body?: string }

export const hasBody = (method: Method) => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
export const emptyInput = (method: Method): TestInput => ({ params: {}, query: '', body: ['POST', 'PUT', 'PATCH'].includes(method) ? '{\n  \n}' : '' })

const wellFormed = (text: string) => text.replace(/[\ud800-\udfff]/gu, '\ufffd')
const encodeValue = (value: string) => encodeURIComponent(wellFormed(value))
/** Protege só o que quebraria o endereço; o que já veio como %20 fica. */
const encodeRest = (text: string, allowed: RegExp) =>
  wellFormed(text).replace(/%(?![\da-f]{2})/gi, '%25').replace(allowed, char => encodeURIComponent(char))
const encodePath = (path: string) => encodeRest(path, /[^\w\-.~!$&'()*+,;=:@%/]/gu)
const encodeQuery = (query: string) => encodeRest(query, /[^\w\-.~!$&'()*+,;=:@%/?[\]]/gu)

export function base64(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
}

/** `.` e `..` sumiriam do endereço no caminho até o servidor. */
export const missingParams = (route: Route, input: TestInput) =>
  paramsOf(route.path).filter(name => !input.params[name]?.trim() || /^\.{1,2}$/.test(input.params[name].trim()))

export function buildRequest(address: string, route: Route, input: TestInput = { params: {}, query: '', body: '' }): MockRequest {
  const values = Object.fromEntries(Object.entries(input.params).map(([name, value]) => [name, value.trim()]))
  const query = input.query.trim().replace(/^\?/, '')
  const body = hasBody(route.method) && input.body ? input.body : undefined
  return {
    method: route.method,
    url: address + encodePath(fillPath(route.path, values, encodeValue)) + (query && `?${encodeQuery(query)}`),
    headers: {
      ...(route.authType === 'bearer' && { Authorization: `Bearer ${route.authValue}` }),
      ...(route.authType === 'basic' && { Authorization: `Basic ${base64(route.authValue)}` }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    ...(route.authType === 'basic' && { basic: route.authValue }),
    body,
  }
}

/** Entre aspas simples o terminal não interpreta nada; a própria aspa sai, entra escapada e volta. */
const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`

export function toCurl({ method, url, headers, basic, body }: MockRequest): string {
  // -X HEAD ficaria esperando um corpo que não vem
  const lines = [method === 'HEAD' ? `curl --head ${quote(url)}` : `curl -X ${method} ${quote(url)}`]
  // Colchetes e chaves no endereço seriam lidos como lista pelo curl
  if (/[[\]{}]/.test(url)) lines[0] += ' --globoff'
  const user = basic?.includes(':') ? basic : undefined
  for (const [name, value] of Object.entries(headers)) {
    if (name === 'Authorization' && user !== undefined) lines.push(`-u ${quote(user)}`)
    else lines.push(`-H ${quote(`${name}: ${value}`)}`)
  }
  // --data-raw: um corpo que começa com @ não vira nome de arquivo
  if (body !== undefined) lines.push(`--data-raw ${quote(body)}`)
  return lines.join(' \\\n  ')
}
