/**
 * JSON como texto: achar o erro, colorir e formatar sem passar pelos valores.
 * Passar por JSON.parse mudaria o conteúdo (número longo perde dígitos, 1.0
 * vira 1, chave repetida some).
 */
export type TokenType = 'key' | 'string' | 'literal' | 'mark' | 'space' | 'other'
export type Token = { type: TokenType; text: string }

const TOKEN = /("(?:\\.|[^"\\])*"?)(?=(\s*:)?)|(-?\d[\d.eE+-]*|\b(?:true|false|null)\b)|([{}[\],:])|(\s+)|([^\s"{}[\],:]+)/gs

export function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  for (const match of text.matchAll(TOKEN)) {
    const [whole, string, colon, literal, mark, space] = match
    const type = string !== undefined ? (colon ? 'key' : 'string')
      : literal !== undefined ? 'literal' : mark !== undefined ? 'mark' : space !== undefined ? 'space' : 'other'
    tokens.push({ type, text: whole })
  }
  return tokens
}

export type JsonError = { position: number; line: number; atEnd: boolean }

/** O primeiro erro de sintaxe, ou null. Texto vazio não é erro: é resposta sem corpo. */
export function findJsonError(text: string): JsonError | null {
  if (!text.trim()) return null
  try {
    JSON.parse(text)
    return null
  } catch {
    const position = errorPosition(text)
    let line = 1
    for (let i = text.indexOf('\n'); i !== -1 && i < position; i = text.indexOf('\n', i + 1)) line++
    return { position, line, atEnd: position >= text.trimEnd().length }
  }
}

const STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y // eslint-disable-line no-control-regex
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y
const WORD = /true|false|null/y
const SPACE = /[ \t\n\r]*/y

/** A mensagem de erro de cada navegador é diferente; a posição, aqui, não. */
function errorPosition(text: string): number {
  let at = 0
  const take = (pattern: RegExp) => {
    pattern.lastIndex = at
    if (!pattern.test(text)) return false
    at = pattern.lastIndex
    return true
  }
  const open: ('{' | '[')[] = []
  let expect: 'value' | 'valueOrEnd' | 'key' | 'keyOrEnd' | 'after' = 'value'
  for (;;) {
    take(SPACE)
    const char = text[at]
    if (char === undefined) return text.length
    if (expect === 'after') {
      const top = open.at(-1)
      if (!top) return at
      if (char === ',') { at++; expect = top === '{' ? 'key' : 'value' }
      else if (char === (top === '{' ? '}' : ']')) { at++; open.pop() }
      else return at
    } else if (expect === 'key' || expect === 'keyOrEnd') {
      if (char === '}' && expect === 'keyOrEnd') { at++; open.pop(); expect = 'after'; continue }
      if (!take(STRING)) return at
      take(SPACE)
      if (text[at] !== ':') return at
      at++
      expect = 'value'
    } else {
      if (char === ']' && expect === 'valueOrEnd') { at++; open.pop(); expect = 'after' }
      else if (char === '{') { at++; open.push('{'); expect = 'keyOrEnd' }
      else if (char === '[') { at++; open.push('['); expect = 'valueOrEnd' }
      else if (take(STRING) || take(NUMBER) || take(WORD)) expect = 'after'
      else return at
    }
  }
}

/** Só a forma muda: cada nome, texto e número sai como entrou. Exige JSON válido. */
export function formatJson(text: string): string {
  const tokens = tokenize(text).filter(token => token.type !== 'space')
  const out: string[] = []
  let depth = 0
  const newLine = () => out.push('\n', '  '.repeat(depth))
  tokens.forEach((token, i) => {
    if (token.type !== 'mark') return void out.push(token.text)
    switch (token.text) {
      case '{': case '[':
        out.push(token.text)
        depth++
        if (!/^[}\]]$/.test(tokens[i + 1]?.text ?? '')) newLine()
        break
      case '}': case ']':
        depth--
        if (!/^[{[]$/.test(tokens[i - 1]?.text ?? '')) newLine()
        out.push(token.text)
        break
      case ',':
        out.push(',')
        newLine()
        break
      default:
        out.push(': ')
    }
  })
  return out.join('')
}
