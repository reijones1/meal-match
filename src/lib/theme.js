// Light/dark theme. index.html sets data-theme on <html> before first paint; this keeps it in
// step afterwards (the toggle, and system changes while no choice is saved).
const STORAGE_KEY = 'mealmatch-theme'
const EVENT = 'mealmatch-themechange'

function savedTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

function apply(theme) {
  document.documentElement.dataset.theme = theme
  window.dispatchEvent(new CustomEvent(EVENT, { detail: theme }))
}

export function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function setTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Private mode or blocked storage: the choice still applies for this visit.
  }
  apply(theme)
}

export function onThemeChange(callback) {
  const handler = (event) => callback(event.detail)
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}

export function followSystemTheme() {
  const query = window.matchMedia?.('(prefers-color-scheme: dark)')
  query?.addEventListener('change', (event) => {
    if (!savedTheme()) apply(event.matches ? 'dark' : 'light')
  })
}
