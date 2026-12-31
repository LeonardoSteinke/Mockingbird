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
