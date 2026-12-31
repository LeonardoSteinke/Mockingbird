import { useEffect, useRef, type ReactNode } from 'react'
import { path } from '../lib/router'
import { useStore } from '../lib/store'

let focusedAt = path.get()

/**
 * O título da tela. Ao navegar, o foco vai para ele, para o leitor de tela
 * anunciar onde a pessoa está; menos quando ela está andando na lista de rotas.
 */
export function Heading({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  const here = useStore(path)
  const element = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusedAt === here) return
    focusedAt = here
    if (!document.activeElement?.closest('.rota, dialog[open]')) element.current?.focus({ preventScroll: true })
  }, [here])
  return <h1 tabIndex={-1} ref={element} className={className} id={id}>{children}</h1>
}
