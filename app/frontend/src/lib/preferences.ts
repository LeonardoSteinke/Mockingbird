import { local, parseJson } from './storage'
import { createStore } from './store'

export type Theme = 'light' | 'dark' | 'system'
export type Language = 'pt' | 'en'

/** Português em qualquer posição da lista basta: é comum ter o sistema em inglês e ler em português. */
export const detectLanguage = (accepted: readonly string[]): Language =>
  accepted.some(tag => /^pt\b/i.test(tag)) ? 'pt' : 'en'

function readLanguage(): Language {
  const saved = local.get('language')
  if (saved === 'pt' || saved === 'en') return saved
  // Escolha feita na versão anterior do site
  const old = parseJson(local.get('language-storage')) as { state?: { language?: string } } | undefined
  if (old?.state?.language) return old.state.language.startsWith('en') ? 'en' : 'pt'
  const { languages, language: first } = globalThis.navigator ?? {}
  return detectLanguage(languages?.length ? languages : first ? [first] : [])
}

const savedTheme = local.get('theme')
export const theme = createStore<Theme>(savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'system')
export const language = createStore<Language>(readLanguage())
export const singleKeys = createStore(local.get('singleKeys') !== 'off')

/** Liga as preferências à página e as guarda para a próxima visita. */
export function applyPreferences() {
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const paint = () => {
    const chosen = theme.get()
    document.documentElement.dataset.theme = chosen !== 'system' ? chosen : dark.matches ? 'dark' : 'light'
  }
  const speak = () => { document.documentElement.lang = language.get() === 'pt' ? 'pt-BR' : 'en' }
  paint()
  speak()
  dark.addEventListener('change', paint)
  theme.subscribe(() => { local.set('theme', theme.get()); paint() })
  language.subscribe(() => { local.set('language', language.get()); speak() })
  singleKeys.subscribe(() => local.set('singleKeys', singleKeys.get() ? 'on' : 'off'))
}
