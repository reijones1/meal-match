import { useState } from 'react'
import { getTravelPreference, setTravelPreference } from '../../../lib/travelPreference'

// LAB ONLY. Home's travel-mode chips: the choice is saved, and a round you start (or a solo game) begins on it.
export function useTravelPreference() {
  const [mode, setMode] = useState(() => getTravelPreference() ?? 'WALKING')
  function choose(next) {
    setMode(next)
    setTravelPreference(next)
  }
  return { travelMode: mode, chooseTravelMode: choose }
}
