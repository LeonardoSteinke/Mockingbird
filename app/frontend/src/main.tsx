import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { drafts, flushDrafts } from './lib/drafts'
import { followKeyboard } from './lib/keyboard'
import { applyPreferences, language } from './lib/preferences'
import { followOtherTabs, onAccountLeft } from './lib/session'
import { dismissAll, dismissPlain } from './lib/toast'
import { warnBeforeUnload } from './lib/unsaved'
import './styles/index.css'

applyPreferences()
followOtherTabs()
followKeyboard()
// Um aviso no idioma antigo ficaria na tela
language.subscribe(dismissPlain)
// O que uma conta apagou não é da próxima
onAccountLeft(dismissAll)
warnBeforeUnload(() => Object.keys(drafts.get()).length > 0)
addEventListener('pagehide', flushDrafts)
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
