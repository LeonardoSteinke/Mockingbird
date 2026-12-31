import type { Texts } from '../i18n/pt'
import { createStore } from './store'

/** Como função, o texto acompanha a troca de idioma. */
type Words = string | ((t: Texts) => string)
export type Toast = {
  id: number; text: Words; ms: number
  action?: { label: Words; run: () => void }
  undo?: boolean
  /** Outro aviso com a mesma chave toma o lugar deste. */
  key?: string
  projectId?: number
  onClose?: () => void
}
type Options = Partial<Omit<Toast, 'text' | 'undo'>> & { undo?: () => void; error?: boolean }

/** Do mais antigo ao mais novo. */
export const toasts = createStore<readonly Toast[]>([])
export const spoken = createStore('')
let nextId = 0

/** Aviso comum só troca de lugar com outro comum: o que tem ação fica até o tempo dele acabar. */
export function notify(text: Words, { undo, error, ...options }: Options = {}): number {
  const action = undo ? { label: (t: Texts) => t.common.undo, run: undo } : options.action
  const same = options.key === undefined ? undefined : toasts.get().find(({ key }) => key === options.key)
  const id = options.id ?? same?.id ?? ++nextId
  const next: Toast = { ...options, id, text, action, undo: !!undo, ms: options.ms ?? (action || error ? 10_000 : 4000) }
  const others = toasts.get().filter(toast => toast.id !== id && (action || toast.action))
  toasts.set([...others, next].sort((a, b) => a.id - b.id))
  return id
}

/** Cabem dois na tela: o comum e os mais novos com ação. Os outros esperam a vez, e o Ctrl Z alcança todos. */
export function onScreen(all: readonly Toast[]): Toast[] {
  const plain = all.filter(({ action }) => !action).slice(-1)
  const actions = all.filter(({ action }) => action).slice(plain.length ? -1 : -2)
  return all.filter(toast => plain.includes(toast) || actions.includes(toast))
}

export const dismiss = (id: number) => toasts.set(toasts.get().filter(toast => toast.id !== id))
export const dismissPlain = () => toasts.set(toasts.get().filter(({ action }) => action))
export const dismissAll = () => toasts.set([])
/** O projeto foi apagado: não há mais onde desfazer. */
export const dismissProject = (projectId: number) => toasts.set(toasts.get().filter(toast => toast.projectId !== projectId))

/** Fechado pela pessoa, e não pelo tempo. */
export function closeToast(toast: Toast) {
  dismiss(toast.id)
  toast.onClose?.()
}

export function runAction(toast: Toast) {
  dismiss(toast.id)
  toast.action?.run()
}

/** Desfaz o mais novo; falso se não há nada a desfazer. */
export function undoLast(): boolean {
  const last = toasts.get().findLast(({ undo }) => undo)
  if (last) runAction(last)
  return !!last
}

/** Diz ao leitor de tela, sem nada na tela. O espaço no fim repete um texto igual. */
export const announce = (text: string) => spoken.set(spoken.get() === text ? `${text}\u00a0` : text)
