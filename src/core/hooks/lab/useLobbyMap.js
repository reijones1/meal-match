import { useEffect, useState } from 'react'
import { getCurrentPosition } from '../../../lib/geolocation'
import { fetchGroupMembersWithLocations, updateMemberLocation } from '../../../lib/groups'
import { centroidOf } from '../../../lib/distance'

const HOST_REFRESH_MS = 15000

// LAB ONLY. The lobby map. Shares this member's location (rounded to ~100 m, the same as the
// swipe screen already does) as soon as they're in the lobby. The security rules let only the
// host read everyone's location, so the host's map shows every member and the midpoint;
// everyone else's shows just themselves. member_locations isn't broadcast live, so the host's
// map refreshes when someone joins and every 15 seconds.
export function useLobbyMap({ group, memberId, isHost, members }) {
  const [self, setSelf] = useState(null)
  const [located, setLocated] = useState([])
  const [status, setStatus] = useState('locating') // locating | ready | denied

  useEffect(() => {
    let cancelled = false
    getCurrentPosition()
      .then((coords) => {
        if (cancelled) return
        setSelf(coords)
        setStatus('ready')
        updateMemberLocation(memberId, group.id, coords).catch((err) => console.error('Could not share location:', err))
      })
      .catch(() => {
        if (!cancelled) setStatus('denied')
      })
    return () => {
      cancelled = true
    }
  }, [memberId, group.id])

  const memberCount = members.length
  useEffect(() => {
    if (!isHost) return undefined
    let cancelled = false
    async function load() {
      try {
        const rows = await fetchGroupMembersWithLocations(group.id)
        if (!cancelled) setLocated(rows.filter((m) => m.lat != null && m.lng != null))
      } catch (err) {
        console.error('Could not load member locations:', err)
      }
    }
    load()
    const timer = setInterval(load, HOST_REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [isHost, group.id, memberCount, self])

  const points = isHost
    ? located.map((m) => ({ id: m.id, name: m.display_name, lat: m.lat, lng: m.lng, isSelf: m.id === memberId }))
    : self
      ? [{ id: memberId, name: members.find((m) => m.id === memberId)?.display_name ?? 'You', ...self, isSelf: true }]
      : []
  const midpoint = points.length >= 2 ? centroidOf(points) : null

  return { mapStatus: status, points, midpoint, seesEveryone: isHost }
}
