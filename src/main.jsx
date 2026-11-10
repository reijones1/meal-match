import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { followSystemTheme } from './lib/theme'

followSystemTheme()

if (import.meta.env.DEV) {
  import('./lib/devChecks').then(({ mealMatchCheck }) => {
    window.mealMatchCheck = mealMatchCheck
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
