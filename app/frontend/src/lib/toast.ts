import { createStore } from './store'

export type Toast = { id: number; text: string; action?: { label: string; run: () => void }; undo?: boolean; ms: number }

export const toast = createStore<Toast | null>(null)
export const spoken = createStore('')
let nextId = 0

/** Um aviso por vez. Com ação ou erro, fica mais tempo na tela. */
export function notify(text: string, options: { undo?: { label: string; run: () => void }; action?: Toast['action']; error?: boolean; ms?: number } = {}) {
  const action = options.undo ?? options.action
  toast.set({ id: ++nextId, text, action, undo: !!options.undo, ms: options.ms ?? (action || options.error ? 10_000 : 4000) })
}

export const dismiss = (id?: number) => { if (id === undefined || toast.get()?.id === id) toast.set(null) }

export function runToastAction() {
  const current = toast.get()
  toast.set(null)
  current?.action?.run()
}

/** Diz ao leitor de tela, sem nada na tela. O espaço no fim repete um texto igual. */
export const announce = (text: string) => spoken.set(spoken.get() === text ? `${text}\u00a0` : text)
