import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { applyPreferences } from './lib/preferences'
import './styles/index.css'

applyPreferences()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
