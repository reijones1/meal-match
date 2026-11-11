import { useEffect, useState } from 'react'
import { fetchGroup, setGroupTravelMode } from '../../../lib/groups'

// LAB ONLY. The group's travel mode as chips on the Swipe screen. The host can change it (the
// same setting the results screen uses); everyone else sees it.
export function useGroupTravelMode({ group, isHost }) {
  const [travelMode, setTravelMode] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetchGroup(group.id)
      .then((row) => {
        if (!cancelled) setTravelMode(row?.travel_mode ?? 'WALKING')
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [group.id])

  async function chooseTravelMode(mode) {
    if (!isHost) return
    const previous = travelMode
    setTravelMode(mode)
    try {
      await setGroupTravelMode(group.id, mode)
    } catch (err) {
      console.error('Could not change travel mode:', err)
      setTravelMode(previous)
    }
  }

  return { travelMode, chooseTravelMode, canChange: isHost }
}
