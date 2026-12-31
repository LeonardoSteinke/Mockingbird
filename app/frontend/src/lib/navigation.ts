import { createStore } from './store'

type Guard = {
  /** Verdadeiro se sair para este caminho perderia texto. */
  blocks: (to: string) => boolean
  /** Pergunta, e chama `proceed` quando não houver mais o que perder. */
  ask: (proceed: () => void) => void
}
type Host = Pick<Window, 'history' | 'location'> & { addEventListener: (type: 'popstate', listener: (event: PopStateEvent) => void) => void }

const indexOf = (state: unknown) =>
  typeof state === 'object' && state !== null && 'i' in state && typeof state.i === 'number' ? state.i : null

/**
 * O endereço da página, com alguém que pode segurar a saída. Cada entrada do
 * histórico leva um número: quando o Voltar do navegador é recusado, dá para
 * desfazer o passo exato, sem estragar a sequência.
 */
export function createNavigation(host: Host) {
  const { history, location } = host
  const path = createStore(location.pathname)
  let guard: Guard | null = null
  let index = indexOf(history.state) ?? 0
  let undoing = false
  if (indexOf(history.state) === null) history.replaceState({ i: index }, '')

  /** `then` roda só depois de a saída ser aceita. */
  function navigate(to: string, options: { replace?: boolean; then?: () => void } = {}) {
    if (to === path.get()) return options.then?.()
    if (guard?.blocks(to)) return guard.ask(() => navigate(to, options))
    if (options.replace) history.replaceState({ i: index }, '', to)
    else history.pushState({ i: ++index }, '', to)
    path.set(to)
    options.then?.()
  }

  host.addEventListener('popstate', event => {
    if (undoing) {
      undoing = false
      return
    }
    const to = location.pathname
    const target = indexOf(event.state)
    if (to !== path.get() && guard?.blocks(to)) {
      if (target === null || target === index) {
        history.pushState({ i: index }, '', path.get())
        guard.ask(() => navigate(to))
      } else {
        const steps = target - index
        undoing = true
        history.go(-steps)
        guard.ask(() => history.go(steps))
      }
      return
    }
    index = target ?? index
    path.set(to)
  })

  return { path, navigate, setGuard(next: Guard | null) { guard = next } }
}
