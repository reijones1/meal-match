import { useEffect, useRef, useState } from 'react'
import { createHtmlOverlayMarker } from '../../lib/htmlMarker'
import { useDesign } from '../designContext'

// A small map of group members and their midpoint, for designs with a lobby map.
// Pin looks come from the design (map.decorateMemberPin / map.decorateMidpoint).
function MembersMap({ points, midpoint, className = '', onError }) {
  const { map: designMap } = useDesign()
  const divRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.google.maps.importLibrary('maps').then(({ Map }) => {
      if (cancelled || !divRef.current) return
      mapRef.current = new Map(divRef.current, {
        center: midpoint ?? points[0] ?? { lat: 51.5, lng: -0.12 },
        zoom: 14,
        styles: designMap.styles(),
        disableDefaultUI: true,
        gestureHandling: 'cooperative',
        clickableIcons: false,
      })
      setReady(true)
    }).catch((err) => {
      // The Google script didn't load (blocked, offline, bad key). The caller shows the list instead.
      console.warn('Could not load the map:', err)
      if (!cancelled) onError?.()
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const signature = JSON.stringify([points, midpoint])
  useEffect(() => {
    if (!ready || !mapRef.current) return
    markersRef.current.forEach((m) => m.setMap(null))
    markersRef.current = []
    const google = window.google
    for (const point of points) {
      const el = document.createElement('div')
      designMap.decorateMemberPin(el, point)
      markersRef.current.push(createHtmlOverlayMarker(mapRef.current, point, el))
    }
    if (midpoint) {
      const el = document.createElement('div')
      designMap.decorateMidpoint(el)
      markersRef.current.push(createHtmlOverlayMarker(mapRef.current, midpoint, el))
    }
    if (points.length >= 2) {
      const bounds = new google.maps.LatLngBounds()
      points.forEach((p) => bounds.extend(p))
      mapRef.current.fitBounds(bounds, 48)
    } else if (points[0]) {
      mapRef.current.setCenter(points[0])
      mapRef.current.setZoom(15)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, signature, designMap])

  return <div ref={divRef} className={className} role="img" aria-label="Map of where the group is" />
}

export default MembersMap
