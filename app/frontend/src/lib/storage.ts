/** O navegador pode recusar o armazenamento (modo privado, cota cheia): o site segue sem ele. */
const guard = (kind: 'localStorage' | 'sessionStorage') => ({
  get(key: string): string | null {
    try { return globalThis[kind].getItem(key) } catch { return null }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) globalThis[kind].removeItem(key)
      else globalThis[kind].setItem(key, value)
    } catch { /* fica só na memória */ }
  },
})

export const local = guard('localStorage')
export const tab = guard('sessionStorage')

export function parseJson(text: string | null): unknown {
  if (text === null) return undefined
  try { return JSON.parse(text) } catch { return undefined }
}
