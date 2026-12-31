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
