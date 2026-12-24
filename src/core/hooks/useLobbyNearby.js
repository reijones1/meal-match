import { useEffect } from 'react'
import { startingPointOf } from '../../lib/distance'
import { DEFAULT_RADIUS_MILES, fetchLobbyLocations, withLocations } from '../../lib/groups'
import { getNearbyChecker } from '../../lib/nearbyCuisines'

const REFRESH_MS = 15000

// Host only. Finds where the search will start from (where the host is, see startingPointOf) and
// starts the free "enough restaurants nearby" checks as soon as it can, so that step 1 and step 2
// can be built with no wait. Re-runs when people join or leave or the starting point moves (the
// checker is only replaced when it has moved about a mile, and only a few times). The answers
// stay in memory (see nearbyCuisines.js); nothing is stored. Location points come from the same
// database function the lobby map uses, so this makes no extra Google calls beyond the checks.
export function useLobbyNearby({ groupId, isHost, members }) {
  useEffect(() => {
    if (!isHost) return undefined
    let cancelled = false
    async function refresh() {
      try {
        const rows = await fetchLobbyLocations(groupId)
        const center = startingPointOf(withLocations(members, rows))
        if (cancelled || !center) return
        getNearbyChecker(groupId, { center, radiusMiles: DEFAULT_RADIUS_MILES })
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
  }, [groupId, isHost, members])
}
