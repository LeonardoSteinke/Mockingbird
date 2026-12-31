import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { drafts, flushDrafts } from './lib/drafts'
import { applyPreferences, language } from './lib/preferences'
import { followOtherTabs } from './lib/session'
import { dismiss } from './lib/toast'
import { warnBeforeUnload } from './lib/unsaved'
import './styles/index.css'

applyPreferences()
followOtherTabs()
// Um aviso no idioma antigo ficaria na tela
language.subscribe(() => dismiss())
warnBeforeUnload(() => Object.keys(drafts.get()).length > 0)
addEventListener('pagehide', flushDrafts)
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
