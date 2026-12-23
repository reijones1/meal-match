import { useEffect, useRef, useState } from 'react'
import { createHtmlOverlayMarker } from '../../lib/htmlMarker'
import { placeMapsUrl } from '../../lib/mapsUrl'
import { viewOf } from '../../lib/mapView'
import { onThemeChange } from '../../lib/theme'
import { useDesign } from '../designContext'

// A key whose "API restrictions" allowlist doesn't cover Maps JavaScript API doesn't reject
// cleanly — `new Map()` itself succeeds, and the failure only shows up later as Google's own
// fallback UI (a `.gm-err-container`) silently replacing the div's contents. There's no
// promise rejection or event for this, so a MutationObserver is the only reliable way to
// notice it and swap in a message that matches the app instead of Google's default box.
function watchForMapError(container, onError) {
  const observer = new MutationObserver(() => {
    if (container.querySelector('.gm-err-container')) {
      onError()
      observer.disconnect()
    }
  })
  observer.observe(container, { childList: true, subtree: true })
  return observer
}

// Order-independent signature for "is this genuinely a new set of pins" (a new search, a new
// location) vs. "same restaurants, just re-sorted" — the drop-in animation should only replay
// for the former, per the one-moment-only requirement.
function restaurantSetSignature(userLocation, restaurants) {
  const ids = restaurants.map((r) => r.id).sort().join(',')
  return `${userLocation?.lat},${userLocation?.lng}|${ids}`
}

const DEFAULT_ZOOM = 14
// For a shortlist, in pixels: room at the top for the pins, which stand on their places, at the sides for the
// "Expand map" button, and at the bottom for Google's logo.
const SHORTLIST_FIT = { padding: { top: 44, right: 64, bottom: 28, left: 64 }, maxZoom: 16 }

// `shortlist`: these are the few places in the group's vote, or the one that won it. The map zooms so that they and
// the search centre are all on it, and no pin stands out from the others.
function RestaurantMap({
  userLocation,
  restaurants,
  activeId,
  onMarkerClick,
  muted = false,
  cuisineEmoji,
  shortlist = false,
  variant = 'full',
  onExpandRequest,
}) {
  const mapDivRef = useRef(null)
  const mapRef = useRef(null)
  // { [restaurantId]: { marker, restaurant } } — persists across renders so click handlers
  // and the preview overlay's elementsFromPoint lookup can find a pin's restaurant.
  const markerEntriesRef = useRef({})
  const userMarkerRef = useRef(null)
  const lastActiveIdRef = useRef(null)
  const lastSignatureRef = useRef(null)
  const [mapError, setMapError] = useState(false)

  const isPreview = variant === 'preview'
  const { map: designMap } = useDesign()

  // Opens the restaurant's own Google Maps listing (photos, reviews, hours) in a new tab —
  // this is what a marker *double*-click does. A single click just selects/highlights the
  // restaurant in the side list (see the activeId effect below) — no navigation, no delay.
  function openListing(restaurant) {
    window.open(placeMapsUrl(restaurant.id, restaurant.name), '_blank', 'noopener,noreferrer')
  }

  // Finds which pin (if any) sits under a point, for the preview overlay handlers below.
  function pinRestaurantAtPoint(x, y) {
    const stack = document.elementsFromPoint(x, y)
    const pinEl = stack.find((el) => el.classList?.contains('map-pin'))
    return pinEl && markerEntriesRef.current[pinEl.dataset.restaurantId]?.restaurant
  }

  // The preview map's single full-cover "tap to expand" button sits above everything
  // (including the pins) so the whole area is one tappable affordance. To still let a tap
  // that lands on a pin select it (or double-tap it to open its listing) instead of
  // expanding, these check what's actually underneath the tap via elementsFromPoint rather
  // than relying on click-through.
  function handlePreviewOverlayClick(event) {
    const restaurant = pinRestaurantAtPoint(event.clientX, event.clientY)
    if (restaurant) {
      onMarkerClick?.(restaurant.id)
      return
    }
    onExpandRequest?.()
  }

  function handlePreviewOverlayDoubleClick(event) {
    const restaurant = pinRestaurantAtPoint(event.clientX, event.clientY)
    if (restaurant) openListing(restaurant)
  }

  // Create the map once. This deliberately has no `mapId` — Google only supports the JS
  // `styles` array (used below to recolor the map from this app's own CSS tokens) on maps
  // *without* one; a mapId switches styling to a Cloud Console-managed style instead, which
  // can't be driven from code. Markers are hand-built HTML overlays for the same reason
  // (AdvancedMarkerElement requires a mapId) — see src/lib/htmlMarker.js.
  useEffect(() => {
    let cancelled = false
    let observer = null

    async function init() {
      try {
        const { Map } = await window.google.maps.importLibrary('maps')
        if (cancelled || !mapDivRef.current) return
        mapRef.current = new Map(mapDivRef.current, {
          center: userLocation,
          zoom: DEFAULT_ZOOM,
          styles: designMap.styles(),
          clickableIcons: false,
          // A marker double-click opens its listing, not a map zoom — see the pins' own
          // dblclick listener below, which also stops the event from reaching the map itself.
          disableDoubleClickZoom: true,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          zoomControl: !isPreview,
          gestureHandling: isPreview ? 'none' : 'greedy',
          keyboardShortcuts: !isPreview,
        })
        observer = watchForMapError(mapDivRef.current, () => {
          if (!cancelled) setMapError(true)
        })
      } catch {
        if (!cancelled) setMapError(true)
      }
    }

    init()
    return () => {
      cancelled = true
      observer?.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // (Re)place every marker whenever the result set or user location changes.
  useEffect(() => {
    let cancelled = false

    async function placeMarkers() {
      await window.google.maps.importLibrary('maps')
      if (cancelled || !mapRef.current) return

      const signature = restaurantSetSignature(userLocation, restaurants)
      const shouldAnimate = signature !== lastSignatureRef.current
      lastSignatureRef.current = signature

      userMarkerRef.current?.setMap(null)
      Object.values(markerEntriesRef.current).forEach(({ marker }) => marker.setMap(null))
      markerEntriesRef.current = {}

      const view = shortlist
        ? viewOf(
            [userLocation, ...restaurants.map((r) => r.location).filter(Boolean)],
            { width: mapDivRef.current.clientWidth, height: mapDivRef.current.clientHeight },
            SHORTLIST_FIT,
          )
        : { center: userLocation, zoom: DEFAULT_ZOOM }
      mapRef.current.setCenter(view.center)
      if (isPreview || shortlist) mapRef.current.setZoom(view.zoom) // for the whole list, people zoom the big map themselves

      const userPin = document.createElement('div')
      userPin.className = 'map-user-pin'
      if (shouldAnimate) userPin.classList.add('map-pin-enter')
      designMap.decorateUserPin(userPin)
      userMarkerRef.current = createHtmlOverlayMarker(mapRef.current, userLocation, userPin)

      restaurants.forEach((restaurant, index) => {
        if (!restaurant.location) return

        const pin = document.createElement('div')
        pin.className = 'map-pin'
        pin.dataset.restaurantId = String(restaurant.id)
        if (shouldAnimate) {
          pin.classList.add('map-pin-enter')
          pin.style.animationDelay = `${Math.min(index * 45, 400)}ms`
        }
        // What the pin looks like is up to the design (numbered squares, emoji pins, ...).
        designMap.decoratePin(pin, { restaurant, index, muted, cuisineEmoji, shortlist })

        const marker = createHtmlOverlayMarker(mapRef.current, restaurant.location, pin)

        // On the expanded/full map, a single pin click selects/highlights it in the list
        // (instant, no delay); a double-click opens its listing instead (the preview map's
        // pins are handled by the overlay button instead — see handlePreviewOverlayClick).
        if (!isPreview) {
          pin.addEventListener('click', () => onMarkerClick?.(restaurant.id))
          pin.addEventListener('dblclick', (event) => {
            // Stops the double-click from also reaching the map underneath and zooming it —
            // belt-and-suspenders alongside the map's own disableDoubleClickZoom option.
            event.stopPropagation()
            openListing(restaurant)
          })
        }

        markerEntriesRef.current[restaurant.id] = { marker, restaurant }
      })
    }

    placeMarkers()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurants, userLocation, onMarkerClick, muted, cuisineEmoji, shortlist, isPreview, designMap])

  // Map colours follow the light/dark theme.
  useEffect(() => {
    mapRef.current?.setOptions({ styles: designMap.styles() })
    return onThemeChange(() => mapRef.current?.setOptions({ styles: designMap.styles() }))
  }, [designMap])

  // Selecting a restaurant — from a marker click or a list-item tap — pans to it and gives
  // its pin a visually distinct "active" look. No navigation happens here.
  useEffect(() => {
    if (isPreview) return
    const entries = markerEntriesRef.current

    if (lastActiveIdRef.current && entries[lastActiveIdRef.current]) {
      entries[lastActiveIdRef.current].marker.content?.classList.remove('map-pin-active')
    }
    lastActiveIdRef.current = activeId

    if (!activeId || !entries[activeId] || !mapRef.current) return

    const { marker } = entries[activeId]
    marker.content?.classList.add('map-pin-active')
    mapRef.current.panTo(marker.position)
  }, [activeId, isPreview])

  if (mapError) {
    return (
      <p className="restaurant-status restaurant-error">
        The map couldn't load right now. The list below still works — see it for directions.
      </p>
    )
  }

  return (
    <div className={`restaurant-map restaurant-map-${variant}`}>
      <div ref={mapDivRef} className="restaurant-map-canvas" role="application" aria-label="Map of nearby restaurants" />
      {isPreview && (
        <button
          type="button"
          className="map-expand-overlay"
          onClick={handlePreviewOverlayClick}
          onDoubleClick={handlePreviewOverlayDoubleClick}
          aria-label="Expand map"
        >
          <designMap.ExpandHint />
        </button>
      )}
    </div>
  )
}

export default RestaurantMap
