import { useEffect, useState } from 'react'
import { currentTheme, onThemeChange, setTheme } from '../../../lib/theme'
import { MoonIcon, SunIcon } from './icons'

// Shows the icon for the theme you'd switch to. Rendered in the top corner of every screen and
// inside the settings pop-up; both copies stay in step through the theme change event.
function ThemeToggle({ className = 'corner-button' }) {
  const [theme, setThemeState] = useState(currentTheme)

  useEffect(() => onThemeChange(setThemeState), [])

  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className={className}
      onClick={() => setTheme(next)}
      aria-label={next === 'dark' ? 'Switch to dark mode' : 'Switch to light mode'}
    >
      {next === 'dark' ? <MoonIcon /> : <SunIcon />}
    </button>
  )
}

export default ThemeToggle
