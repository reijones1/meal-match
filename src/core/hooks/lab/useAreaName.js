import { useEffect, useState } from 'react'
import { getCurrentPosition } from '../../../lib/geolocation'

const CACHE_KEY = 'mealmatch-area-name'
// Remembered when the lookup fails (e.g. the API key doesn't allow Geocoding), so it isn't
// retried on every visit this session.
const NO_NAME = '__none__'

// LAB ONLY. The area you're in ("Soho"), for Home's location row: your device's location, then
// one Google reverse-geocode lookup. Cached for the browser session so it isn't looked up on
// every visit. status: locating | ready | unknown (no name found) | denied (no location).
export function useAreaName() {
  const [state, setState] = useState(() => {
    try {
      const cached = sessionStorage.getItem(CACHE_KEY)
      if (cached === NO_NAME) return { status: 'unknown', area: null }
      if (cached) return { status: 'ready', area: cached }
    } catch {
      // No cache available.
    }
    return { status: 'locating', area: null }
  })

  useEffect(() => {
    if (state.status !== 'locating') return undefined
    let cancelled = false
    getCurrentPosition()
      .then(async (coords) => {
        try {
          const { Geocoder } = await window.google.maps.importLibrary('geocoding')
          const { results } = await new Geocoder().geocode({ location: coords })
          const components = results.flatMap((r) => r.address_components)
          const pick = (types) => components.find((c) => types.some((t) => c.types.includes(t)))?.long_name
          const area = pick(['neighborhood']) ?? pick(['sublocality', 'sublocality_level_1']) ?? pick(['postal_town', 'locality'])
          if (cancelled) return
          if (area) {
            try {
              sessionStorage.setItem(CACHE_KEY, area)
            } catch {
              // Not cached; fine.
            }
          }
          setState({ status: area ? 'ready' : 'unknown', area: area ?? null })
        } catch {
          try {
            sessionStorage.setItem(CACHE_KEY, NO_NAME)
          } catch {
            // Not cached; fine.
          }
          if (!cancelled) setState({ status: 'unknown', area: null })
        }
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'denied', area: null })
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return state
}
