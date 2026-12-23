import { useEffect, useRef, useState } from 'react'
import { createCatchUp } from '../../lib/catchUp'

// How often a screen checks for itself while it waits for other people.
export const WAITING_MS = 5000

// Runs `read(signal)`, which reads where the group is from the database, whenever live updates may
// have been missed: when the page is looked at again, when the connection comes back and, with
// `everyMs`, at a steady pace while the page is on screen. The hook also returns a function that asks
// for a read, for when a live channel connects. `signal` is aborted once the screen has gone, so check
// it after waiting for the database and before changing anything. After `stuckMs`, a read that hangs no
// longer holds up the next one.
export function useCatchUp(read, { everyMs = null, stuckMs } = {}) {
  const latest = useRef(read)
  const signal = useRef(null)
  const [catchUp] = useState(() => createCatchUp(() => latest.current(signal.current), { stuckMs }))

  useEffect(() => {
    latest.current = read
  })

  useEffect(() => {
    const controller = new AbortController()
    signal.current = controller.signal
    const onVisible = () => {
      if (document.visibilityState === 'visible') catchUp.ask()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onVisible)
    window.addEventListener('online', catchUp.ask)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onVisible)
      window.removeEventListener('online', catchUp.ask)
      catchUp.cancel()
      controller.abort()
    }
  }, [catchUp])

  useEffect(() => {
    if (!everyMs) return undefined
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') catchUp.tick()
    }, everyMs)
    return () => clearInterval(timer)
  }, [catchUp, everyMs])

  return catchUp.ask
}
