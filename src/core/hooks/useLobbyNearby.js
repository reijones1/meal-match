import { useEffect } from 'react'
import { centroidOf } from '../../lib/distance'
import { DEFAULT_RADIUS_MILES, fetchLobbyLocations } from '../../lib/groups'
import { getNearbyChecker } from '../../lib/nearbyCuisines'

const REFRESH_MS = 15000

// Host only. Works out the group's search centre from the members who've shared a location and
// starts the free "enough restaurants nearby" checks as soon as there is one, so that step 1 and
// step 2 can be built with no wait. Re-runs when people join or leave or the centre moves (the
// checker is only replaced when the centre has moved about a mile, and only a few times). The answers
// stay in memory (see nearbyCuisines.js); nothing is stored. Location points come from the same
// database function the lobby map uses, so this makes no extra Google calls beyond the checks.
export function useLobbyNearby({ groupId, isHost, memberCount }) {
  useEffect(() => {
    if (!isHost) return undefined
    let cancelled = false
    async function refresh() {
      try {
        const rows = await fetchLobbyLocations(groupId)
        if (cancelled || rows.length === 0) return
        getNearbyChecker(groupId, { center: centroidOf(rows), radiusMiles: DEFAULT_RADIUS_MILES })
      } catch (err) {
        console.warn('Could not start the nearby checks:', err)
      }
    }
    refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [groupId, isHost, memberCount])
}
