/** Aceita o caminho com ou sem a barra do começo. */
export const asPath = (text: string) => `/${text.trim().replace(/^\/+/, '')}`

/** A mesma regra do servidor: `:` seguido de letra ou `_`, no segmento inteiro. */
const PARAM = /^:([\p{L}_][\p{L}\p{N}_-]*)$/u

export const paramsOf = (path: string): string[] =>
  [...new Set(path.split('/').flatMap(segment => PARAM.exec(segment)?.[1] ?? []))]

export const fillPath = (path: string, values: Record<string, string>, encode: (value: string) => string): string =>
  path.split('/').map(segment => {
    const name = PARAM.exec(segment)?.[1]
    return name && values[name] ? encode(values[name]) : segment
  }).join('/')

const LOOKS_LIKE_ID = /^(\d+|[0-9a-f]{16,}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i

/** `/pedidos/8731` vira `/pedidos/:id`. */
export function withParams(path: string): string {
  const used = new Set(paramsOf(path))
  let n = 1
  return path.split('/').map(segment => {
    if (!LOOKS_LIKE_ID.test(segment)) return segment
    let name = 'id'
    while (used.has(name)) name = `id${++n}`
    used.add(name)
    return `:${name}`
  }).join('/')
}

/** O caminho cru de uma chamada, legível. O servidor compara os trechos já decodificados. */
export const readablePath = (path: string) => path.split('/').map(segment => {
  try {
    const text = decodeURIComponent(segment)
    return /[/%?#\s\p{C}]/u.test(text) ? segment : text
  } catch {
    return segment
  }
}).join('/')

const split = (path: string) => path.replace(/(.)\/$/, '$1').slice(1).split('/')
const decode = (segment: string) => {
  try { return decodeURIComponent(segment) } catch { return segment }
}

/** A mesma escolha do servidor: texto idêntico, depois mais trechos fixos, depois o fixo mais à esquerda. */
export function matchRoute<T extends { path: string }>(routes: T[], path: string): T | undefined {
  const wanted = split(path).map(decode)
  const patterns = routes.flatMap(route => {
    const segments = split(route.path)
    if (segments.length !== wanted.length || !segments.every((segment, i) => (PARAM.test(segment) ? wanted[i] !== '' : decode(segment) === wanted[i]))) return []
    return [{ route, fixed: segments.map(segment => (PARAM.test(segment) ? '0' : '1')).join('') }]
  })
  const count = (fixed: string) => fixed.replaceAll('0', '').length
  patterns.sort((a, b) => count(b.fixed) - count(a.fixed) || b.fixed.localeCompare(a.fixed))
  return routes.find(route => route.path === path) ?? patterns[0]?.route
}
