import { useSyncExternalStore } from 'react'

export type Layout = 'mesa' | 'tablet' | 'celular'

const desk = globalThis.matchMedia?.('(min-width: 1180px)')
const tablet = globalThis.matchMedia?.('(min-width: 720px)')

export const currentLayout = (): Layout => (desk?.matches ? 'mesa' : tablet?.matches ? 'tablet' : 'celular')

function subscribe(listener: () => void) {
  desk?.addEventListener('change', listener)
  tablet?.addEventListener('change', listener)
  return () => {
    desk?.removeEventListener('change', listener)
    tablet?.removeEventListener('change', listener)
  }
}

/** Mesa: três colunas; tablet: duas; celular: uma coisa por vez. */
export const useLayout = () => useSyncExternalStore(subscribe, currentLayout)

export const isMac = /mac|iphone|ipad/i.test(globalThis.navigator?.platform ?? '')
export const ctrlKey = isMac ? '⌘' : 'Ctrl'
