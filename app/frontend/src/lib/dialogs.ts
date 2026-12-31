import type { ReactElement } from 'react'
import { createStore } from './store'

type OpenDialog = { id: number; content: ReactElement; className?: string; opener: Element | null }

export const dialog = createStore<OpenDialog | null>(null)
let nextId = 0
let lastOpener: Element | null = null
/** Se o foco volta a quem abriu; não volta quando a ação já levou a pessoa a outro lugar. */
let returnFocus = true
export const shouldReturnFocus = () => returnFocus

/** Um diálogo por vez: abrir outro troca o conteúdo, e o foco ainda volta ao primeiro botão. */
export function openDialog(content: ReactElement, className?: string) {
  // Aberto a partir de outro que acabou de fechar: quem conta é quem abriu o primeiro
  if (!document.activeElement?.closest('dialog')) lastOpener = document.activeElement
  const opener = lastOpener
  returnFocus = true
  dialog.set({ id: ++nextId, content, className, opener })
}

export function closeDialog(options: { returnFocus?: boolean } = {}) {
  returnFocus = options.returnFocus ?? true
  dialog.set(null)
}
