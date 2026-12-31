import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { drafts, flushDrafts } from './lib/drafts'
import { applyPreferences } from './lib/preferences'
import { warnBeforeUnload } from './lib/unsaved'
import './styles/index.css'

applyPreferences()
warnBeforeUnload(() => Object.keys(drafts.get()).length > 0)
addEventListener('pagehide', flushDrafts)
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
