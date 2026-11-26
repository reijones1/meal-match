import { useEffect, useRef, useState } from 'react'
import { getCurrentPosition } from '../../lib/geolocation'
import { fetchLobbyLocations, updateMemberLocation } from '../../lib/groups'
import { centroidOf } from '../../lib/distance'

const REFRESH_MS = 15000
// Someone with no stored location this long after we first saw them is shown as "Location off".
// A phone's location request gives up after 10 seconds, so this leaves a little room after that.
const LOCATION_OFF_AFTER_MS = 15000
const TICK_MS = 5000

// The lobby map. Shares this member's location (rounded to ~100 m, the same as the swipe screen
// does) as soon as they're in the lobby, then shows everyone in the group on the map.
// What each person sees is decided by the database (get_group_member_locations): the host gets
// the ~100 m points, everyone else gets points rounded to about 1 km, and nobody outside the
// group gets anything. member_locations isn't broadcast live, so this refreshes when someone
// joins or leaves and every 15 seconds. These refreshes are Supabase calls only; the Google
// map itself loads once.
export function useLobbyMap({ group, memberId, isHost, members }) {
  const [selfStatus, setSelfStatus] = useState('locating') // locating | ready | denied
  const [locations, setLocations] = useState(null) // null until the first load
  const [now, setNow] = useState(() => Date.now())
  const firstSeen = useRef(new Map())

  useEffect(() => {
    let cancelled = false
    getCurrentPosition()
      .then((coords) => {
        if (cancelled) return
        return updateMemberLocation(memberId, group.id, coords)
          .catch((err) => console.error('Could not share location:', err))
          .then(() => {
            if (!cancelled) setSelfStatus('ready')
          })
      })
      .catch(() => {
        if (!cancelled) setSelfStatus('denied')
      })
    return () => {
      cancelled = true
    }
  }, [memberId, group.id])

  const memberCount = members.length
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const rows = await fetchLobbyLocations(group.id)
        if (!cancelled) setLocations(rows)
      } catch (err) {
        console.error('Could not load member locations:', err)
      }
    }
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [group.id, memberCount, selfStatus])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])

  // Measured from when this browser first saw the member, so a slow or skewed clock can't
  // make someone look "off" the moment the lobby opens.
  for (const m of members) {
    if (!firstSeen.current.has(m.id)) firstSeen.current.set(m.id, Date.now())
  }

  const byMember = new Map((locations ?? []).map((row) => [row.member_id, row]))
  const points = members
    .filter((m) => byMember.has(m.id))
    .map((m) => ({
      id: m.id,
      name: m.display_name,
      lat: byMember.get(m.id).lat,
      lng: byMember.get(m.id).lng,
      isSelf: m.id === memberId,
    }))
  const midpoint = points.length >= 2 ? centroidOf(points) : null

  // 'shared' | 'locating' | 'off' for each member, for the member list.
  const locationStates = {}
  for (const m of members) {
    if (byMember.has(m.id)) locationStates[m.id] = 'shared'
    else if (m.id === memberId && selfStatus === 'denied') locationStates[m.id] = 'off'
    else if (locations && now - (firstSeen.current.get(m.id) ?? now) > LOCATION_OFF_AFTER_MS) locationStates[m.id] = 'off'
    else locationStates[m.id] = 'locating'
  }

  return {
    mapStatus: selfStatus === 'denied' ? 'denied' : locations ? 'ready' : 'locating',
    points,
    midpoint,
    locationStates,
    seesEveryone: true,
    isHost,
  }
}
