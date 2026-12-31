import { Fragment, memo, useMemo } from 'react'
import { byteLength } from '../lib/format'
import { tokenize } from '../lib/json'

/** O olho é o controle: aberto e amarelo, só na resposta que está respondendo. */
export function Eye({ open, singing = 0, small }: { open: boolean; singing?: number; small?: boolean }) {
  return (
    // A chave nova a cada chamada faz a pupila contrair de novo
    <svg key={singing} className={`olho ${open ? 'aberto' : ''} ${singing ? 'canta' : ''} ${small ? 'pequeno' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
      <circle className="iris" cx="12" cy="12" r="10.5" />
      <circle className="pupila" cx="12" cy="12" r="5.5" />
      <circle className="brilho" cx="14" cy="9.8" r="1.5" />
    </svg>
  )
}

export function Status({ code }: { code: number }) {
  return <span className={`st s${String(code)[0]}`}>{code}</span>
}

/** Caminho longo quebra depois da barra, não no meio da palavra. */
export function PathText({ path }: { path: string }) {
  const parts = path.split(/(?<=.\/)(?=.)/)
  return parts.map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)
}

const CLASSES = { string: 'jt', literal: 'jn', mark: 'jp' } as Record<string, string | undefined>
/** Acima disso, colorir custa mais do que ajuda. */
const MAX_PAINTED = 200 * 1024

/** Texto de fora (corpos recebidos) passa por aqui: vira nó de texto, nunca HTML. */
export const Json = memo(function Json({ text }: { text: string }) {
  const tokens = useMemo(() => (byteLength(text) > MAX_PAINTED ? null : tokenize(text)), [text])
  if (!tokens) return text
  return tokens.map((token, i) => {
    const className = CLASSES[token.type]
    return className ? <span key={i} className={className}>{token.text}</span> : token.text
  })
})
