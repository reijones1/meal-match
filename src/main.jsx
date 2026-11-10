import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import DesignLab from './lab/DesignLab'
import { followSystemTheme } from './lib/theme'

followSystemTheme()

if (import.meta.env.DEV) {
  import('./lib/devChecks').then(({ mealMatchCheck }) => {
    window.mealMatchCheck = mealMatchCheck
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <DesignLab />
  </StrictMode>,
)
