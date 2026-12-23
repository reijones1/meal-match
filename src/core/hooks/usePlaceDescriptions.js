import { useEffect, useRef, useState } from 'react'
import { fetchPlaceDescription } from '../../lib/placeDescriptions'

// What each place in the vote is like, fetched as soon as the vote is on screen. `places` is empty when there's
// nothing to describe. Every phone asks for itself, because Google doesn't allow sharing an answer, and asks once
// per place: answers stay in this page's memory only. Resolves to, by place id:
//   { status: 'loading' | 'ready' | 'limit' | 'none' | 'failed', text, sources }
export function usePlaceDescriptions(groupId, places) {
  const [descriptions, setDescriptions] = useState({})
  const askedRef = useRef(new Set()) // each question costs money, so never the same one twice

  const placeIds = places.map((place) => place.id).join('|')
  useEffect(() => {
    if (!placeIds) return
    for (const placeId of placeIds.split('|')) {
      if (askedRef.current.has(placeId)) continue
      askedRef.current.add(placeId)
      const update = (description) => setDescriptions((all) => ({ ...all, [placeId]: description }))
      update({ status: 'loading' })
      fetchPlaceDescription(groupId, placeId).then(
        ({ unavailable, text, sources }) => update({ status: unavailable ?? 'ready', text, sources }),
        (err) => {
          console.error('Could not get a description:', err)
          update({ status: 'failed' })
        },
      )
    }
  }, [groupId, placeIds])

  return descriptions
}
