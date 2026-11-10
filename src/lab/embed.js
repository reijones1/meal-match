// The phone preview loads the app again inside an <iframe>. That copy knows it's embedded, so it
// leaves out the lab's own controls and takes design/theme changes from the main window.
export const IS_EMBEDDED = (() => {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
})()

export const LAB_MESSAGE = 'mealmatch-lab'

// Only messages from this same app (same origin) are acted on.
export function onLabMessage(callback) {
  function handle(event) {
    if (event.origin !== window.location.origin || event.data?.type !== LAB_MESSAGE) return
    callback(event.data)
  }
  window.addEventListener('message', handle)
  return () => window.removeEventListener('message', handle)
}

// Sizes offered in the phone preview (CSS pixels, portrait).
export const PHONE_SIZES = [
  { id: 'small', label: 'Small · 375×667', width: 375, height: 667 },
  { id: 'standard', label: 'Standard · 390×844', width: 390, height: 844 },
  { id: 'large', label: 'Large · 430×932', width: 430, height: 932 },
]
