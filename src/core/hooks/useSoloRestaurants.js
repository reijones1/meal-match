import { useEffect, useMemo, useState } from 'react'
import { milesBetween } from '../../lib/distance'
import { friendlyMessage } from '../../lib/friendlyMessage'
import { getCurrentPosition } from '../../lib/geolocation'
import { getTravelPreference } from '../../lib/travelPreference'
import { geocodeLocationText } from '../../lib/geocode'
import { searchRestaurantsByCuisine } from '../../lib/places'
import { getTravelTimes } from '../../lib/distanceMatrix'
import { placeMessage, sendPlace } from '../../lib/placeVote'
import { bestAndCheapest, sortByBest, sortByCheapest, sortByClosest, withBestScore } from '../../lib/ranking'
import { useShare } from './useShare'

export const SORT_OPTIONS = [
  { id: 'best', label: 'Best' },
  { id: 'cheapest', label: 'Cheapest' },
  { id: 'closest', label: 'Closest' },
]

export const TRAVEL_MODE_OPTIONS = [
  { id: 'WALKING', label: 'Walk' },
  { id: 'TRANSIT', label: 'Transit' },
  { id: 'DRIVING', label: 'Drive' },
]

export const RADIUS_OPTIONS_MILES = [1, 3, 5, 10]
const DEFAULT_RADIUS_MILES = 3 // ~5km — roughly the "reasonable radius" default asked for
const MAX_RESULTS = 10
const SHORTLIST_PLACES = 3 // as many as a group votes on

// `pickedPlace` and `setPickedPlace` (see useResult): only from designs that let you pick one of the first three.
export function useSoloRestaurants({ cuisine, pickedPlace: tappedPlace = null, setPickedPlace }) {
  const [coords, setCoords] = useState(null)
  const [locationStatus, setLocationStatus] = useState('locating') // locating | denied | ready
  const [locationErrorMessage, setLocationErrorMessage] = useState('')

  const [manualLocationInput, setManualLocationInput] = useState('')
  const [manualLocationChecking, setManualLocationChecking] = useState(false)
  const [manualLocationError, setManualLocationError] = useState('')

  const [searchStatus, setSearchStatus] = useState('idle') // idle | searching | success | error
  const [searchError, setSearchError] = useState('')
  const [searchAttempt, setSearchAttempt] = useState(0) // goes up with each "Try again"
  const [baseRestaurants, setBaseRestaurants] = useState([])
  const [restaurants, setRestaurants] = useState([])
  const [allClosedRightNow, setAllClosedRightNow] = useState(false)

  // LAB ONLY: starts on the travel mode picked on Home (design 4), if any.
  const [travelMode, setTravelMode] = useState(() => getTravelPreference() ?? 'WALKING')
  const [travelTimeError, setTravelTimeError] = useState('')

  const [sortMode, setSortMode] = useState('best')
  const [radiusMiles, setRadiusMiles] = useState(DEFAULT_RADIUS_MILES)
  const [activeId, setActiveId] = useState(null)
  const [mapExpanded, setMapExpanded] = useState(false)
  const [browsing, setBrowsing] = useState(false) // looking at the whole list rather than the first three

  const [panelOpen, setPanelOpen] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState('')
  const [areaLabel, setAreaLabel] = useState(null)

  // Fetch location once when this results view first mounts (see RestaurantResults'
  // history — this deliberately doesn't depend on `cuisine`, so switching to a runner-up
  // cuisine re-uses the location already fetched instead of asking again).
  useEffect(() => {
    let cancelled = false

    getCurrentPosition()
      .then((c) => {
        if (cancelled) return
        setCoords(c)
        setLocationStatus('ready')
      })
      .catch((err) => {
        if (cancelled) return
        setLocationErrorMessage(
          err.code === 1
            ? 'Location permission was denied.'
            : "Couldn't get your location automatically.",
        )
        setLocationStatus('denied')
      })

    return () => {
      cancelled = true
    }
  }, [])

  async function handleManualLocationSubmit(event) {
    event.preventDefault()
    const text = manualLocationInput.trim()
    if (!text) return

    setManualLocationChecking(true)
    setManualLocationError('')
    try {
      const result = await geocodeLocationText(text)
      if (!result) {
        setManualLocationError(`Couldn't find "${text}". Try being more specific.`)
        return
      }
      setCoords({ lat: result.lat, lng: result.lng })
      setLocationStatus('ready')
    } catch (err) {
      setManualLocationError(friendlyMessage(err, 'Could not look up that location. Please try again.'))
    } finally {
      setManualLocationChecking(false)
    }
  }

  // Solo equivalent of the group version's setGroupSearchMode + recompute — there's no shared
  // row to write to here, just local state, so overriding `coords` directly is all it takes
  // to re-trigger the same search effect a fresh GPS fix or the denied-location fallback would.
  async function handleApplySearchArea(choice) {
    setApplying(true)
    setApplyError('')
    try {
      setCoords({ lat: choice.lat, lng: choice.lng })
      setLocationStatus('ready')
      setAreaLabel(
        choice.mode === 'visual'
          ? 'Showing results near a custom point on the map'
          : choice.label
            ? `Showing results near ${choice.label}`
            : null,
      )
      setPanelOpen(false)
    } catch (err) {
      setApplyError(friendlyMessage(err, 'Could not update the search area. Please try again.'))
    } finally {
      setApplying(false)
    }
  }

  // Search Places whenever the cuisine, radius, or coords change. Scores/sorts by
  // straight-line distance immediately (so the list isn't empty while waiting), then the
  // effect below replaces that with travel-time-based scoring once it resolves.
  useEffect(() => {
    if (!coords) return
    let cancelled = false

    async function run() {
      setSearchStatus('searching')
      setActiveId(null)
      try {
        const results = await searchRestaurantsByCuisine(cuisine.name, coords, radiusMiles)
        if (cancelled) return
        const withDistance = results
          .map((r) => ({ ...r, distanceMiles: r.location ? milesBetween(coords, r.location) : null }))
          .filter((r) => r.distanceMiles == null || r.distanceMiles <= radiusMiles)

        // Filter out places that are closed right now (or permanently/temporarily closed)
        // before sorting and capping — otherwise a full page of results could collapse to a
        // handful once closed places are removed. Unknown hours are kept, not excluded, per
        // the "don't punish missing data" rule; they're just labeled "Hours unavailable".
        const openOnly = withDistance.filter((r) => !r.openStatus.hoursAvailable || r.openStatus.isOpenNow)
        setAllClosedRightNow(withDistance.length > 0 && openOnly.length === 0)

        const capped = bestAndCheapest(withBestScore(openOnly, 'distanceMiles'), MAX_RESULTS)
        setBaseRestaurants(capped)
        setRestaurants(capped)
        setSearchStatus('success')
      } catch (err) {
        if (cancelled) return
        setSearchError(friendlyMessage(err, 'Something went wrong while searching for restaurants.'))
        setSearchStatus('error')
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [coords, radiusMiles, cuisine, searchAttempt])

  // Enrich with real travel times once the base list (and travel mode) are known. Kept as
  // a separate effect/state from the search above so this can re-run on its own (e.g. the
  // driving/walking toggle) without re-querying Places, and so it can't loop back on itself.
  useEffect(() => {
    if (baseRestaurants.length === 0 || !coords) return
    let cancelled = false

    getTravelTimes(
      coords,
      baseRestaurants.map((r) => r.location),
      travelMode,
    )
      .then((times) => {
        if (cancelled) return
        setTravelTimeError('')
        const merged = baseRestaurants.map((r, i) => ({
          ...r,
          durationText: times[i]?.durationText ?? null,
          durationMinutes: times[i]?.durationMinutes ?? null,
        }))
        setRestaurants(withBestScore(merged, 'durationMinutes'))
      })
      .catch((err) => {
        if (cancelled) return
        // Non-fatal: the list already has straight-line distances to fall back on.
        setTravelTimeError(friendlyMessage(err, 'Could not calculate travel times.'))
      })

    return () => {
      cancelled = true
    }
  }, [baseRestaurants, travelMode, coords])

  const metricKey = restaurants.some((r) => r.durationMinutes != null) ? 'durationMinutes' : 'distanceMiles'

  const sortedRestaurants = useMemo(() => {
    if (sortMode === 'cheapest') return sortByCheapest(restaurants)
    if (sortMode === 'closest') return sortByClosest(restaurants, metricKey)
    return sortByBest(restaurants)
  }, [restaurants, sortMode, metricKey])

  const shortlist = useMemo(() => sortedRestaurants.slice(0, SHORTLIST_PLACES), [sortedRestaurants])
  // The newest copy of it: travel times can arrive after the tap.
  const pickedPlace = tappedPlace && (restaurants.find((r) => r.id === tappedPlace.id) ?? tappedPlace)
  const mapRestaurants = useMemo(
    () => (pickedPlace ? [pickedPlace] : browsing ? sortedRestaurants : shortlist),
    [pickedPlace, browsing, sortedRestaurants, shortlist],
  )

  // Picking a place, going back and opening the whole list each start at the top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pickedPlace?.id, browsing])

  function handlePick(place) {
    setActiveId(null)
    setPickedPlace(place)
  }

  const { outcome, handleShare } = useShare(() => sendPlace(pickedPlace))

  // VisualTab (shared with group mode) expects a `members` list with lat/lng to show pins
  // and place the search pin — a solo session is just "one member": yourself.
  const soloMembers = coords ? [{ id: 'me', display_name: 'You', lat: coords.lat, lng: coords.lng }] : []
  const selectedRestaurant = sortedRestaurants.find((r) => r.id === activeId) ?? sortedRestaurants[0]

  return {
    coords,
    locationStatus,
    locationErrorMessage,
    manualLocationInput,
    setManualLocationInput,
    manualLocationChecking,
    manualLocationError,
    searchStatus,
    searchError,
    restaurants,
    allClosedRightNow,
    travelMode,
    setTravelMode,
    travelTimeError,
    sortMode,
    setSortMode,
    radiusMiles,
    setRadiusMiles,
    activeId,
    setActiveId,
    mapExpanded,
    setMapExpanded,
    panelOpen,
    setPanelOpen,
    applying,
    applyError,
    areaLabel,
    sortedRestaurants,
    shortlist,
    pickedPlace,
    mapRestaurants,
    browsing,
    setBrowsing,
    soloMembers,
    selectedRestaurant,
    handlePick,
    handleUnpick: () => setPickedPlace(null),
    handleRetrySearch: () => setSearchAttempt((n) => n + 1),
    sent: outcome,
    chatText: pickedPlace ? placeMessage(pickedPlace) : '',
    handleSend: handleShare,
    handleManualLocationSubmit,
    handleApplySearchArea,
  }
}
