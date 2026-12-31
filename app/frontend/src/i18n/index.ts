import { language } from '../lib/preferences'
import { useStore } from '../lib/store'
import { en } from './en'
import { pt, type Texts } from './pt'

export type { Texts }

/** Textos no idioma de agora, para usar fora de componente. */
export const texts = (): Texts => (language.get() === 'pt' ? pt : en)

export function useTexts(): Texts {
  return useStore(language) === 'pt' ? pt : en
}
