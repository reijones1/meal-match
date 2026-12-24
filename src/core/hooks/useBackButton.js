import { useEffect, useRef } from 'react'
import { readInviteCode } from '../../lib/invite'

// The app is one page, so without this the phone's Back button (or swiping back) leaves the site from
// wherever you are. While any screen but the home page is showing, one extra step is kept in the browser's
// history: Back uses that step up, and `onBack` decides what it means.
//
// `screen` is null while it isn't known yet (just after a refresh, which keeps the extra step).
const isExtraStep = (state) => state?.dishagree === true
export const addExtraStep = () => window.history.pushState({ ...window.history.state, dishagree: true }, '')

export function useBackButton({ screen, onBack }) {
  const onBackRef = useRef(onBack)
  useEffect(() => {
    onBackRef.current = onBack
  })

  // Nothing is added for the screen someone arrives on: Back from an invite link belongs to the chat it was in.
  const arrivedOnRef = useRef(null)
  useEffect(() => {
    if (screen === null) return
    const stepThere = isExtraStep(window.history.state)
    if (screen === 'home') {
      arrivedOnRef.current = 'home'
      if (stepThere) window.history.back() // home was reached with a button in the app, so the step isn't needed
      return
    }
    arrivedOnRef.current ??= screen
    if (stepThere || arrivedOnRef.current === screen) return
    // An invite link opened while the app was already open is a step of its own.
    if (!readInviteCode()) addExtraStep()
  }, [screen])

  useEffect(() => {
    function handlePopState(event) {
      if (isExtraStep(event.state) || readInviteCode()) return // Forward, or an invite link being opened
      onBackRef.current()
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])
}
