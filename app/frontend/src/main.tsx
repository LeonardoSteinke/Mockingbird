import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { applyPreferences } from './lib/preferences'
import { warnBeforeUnload } from './lib/unsaved'
import './styles/index.css'

applyPreferences()
warnBeforeUnload()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
