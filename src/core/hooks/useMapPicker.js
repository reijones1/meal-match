import { useEffect, useRef, useState } from 'react'
import { centroidOf } from '../../lib/distance'
import { useDesign } from '../designContext'

function getToken(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

// "Adjust search area" on a map: members as dots, a draggable search point starting at their
// midpoint. Returns the ref for the map's container. Map colours and the pin icon come from
// the selected design (designs/<id>/map.js).
export function useMapPicker({ members, onApply }) {
  const { map: designMap } = useDesign()
  const mapDivRef = useRef(null)
  const mapRef = useRef(null)
  const midpointMarkerRef = useRef(null)
  const [pendingPosition, setPendingPosition] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function init() {
      const [{ Map }, { Marker }] = await Promise.all([
        window.google.maps.importLibrary('maps'),
        window.google.maps.importLibrary('marker'),
      ])
      if (cancelled || !mapDivRef.current) return

      const withLocation = members.filter((m) => m.lat != null && m.lng != null)
      const initial = centroidOf(withLocation.map((m) => ({ lat: m.lat, lng: m.lng }))) ?? { lat: 0, lng: 0 }

      const map = new Map(mapDivRef.current, {
        center: initial,
        zoom: 12,
        styles: designMap.styles(),
        clickableIcons: false,
        disableDoubleClickZoom: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: false,
        zoomControl: true,
      })
      mapRef.current = map

      withLocation.forEach((member) => {
        new Marker({
          map,
          position: { lat: member.lat, lng: member.lng },
          title: member.display_name,
          icon: {
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: 6,
            fillColor: getToken('--text-muted'),
            fillOpacity: 1,
            strokeColor: getToken('--surface'),
            strokeWeight: 2,
          },
        })
      })

      const pin = designMap.pickerPin(getToken)
      const midpointMarker = new Marker({
        map,
        position: initial,
        draggable: true,
        title: 'Suggested midpoint — drag to adjust',
        icon: {
          url: pin.url,
          scaledSize: new window.google.maps.Size(pin.width, pin.height),
          anchor: new window.google.maps.Point(pin.anchorX, pin.anchorY),
        },
      })
      midpointMarker.addListener('dragend', (event) => {
        setPendingPosition({ lat: event.latLng.lat(), lng: event.latLng.lng() })
      })
      midpointMarkerRef.current = midpointMarker
      setPendingPosition(initial)
    }

    init()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleUseLocation() {
    if (!pendingPosition) return
    onApply({ mode: 'visual', lat: pendingPosition.lat, lng: pendingPosition.lng, label: null })
  }

  return { mapDivRef, pendingPosition, handleUseLocation }
}
