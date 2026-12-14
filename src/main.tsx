import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { appliquerReglages } from './lib/reglages.ts'
import './style.css'
import './atelier.css'

appliquerReglages()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
