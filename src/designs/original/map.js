import ExpandHint from './screens/MapExpandHint'

// Builds the Google Maps `styles` array from this app's own CSS custom properties (read live,
// so light/dark mode both work automatically) instead of hardcoding a duplicate palette here.
// Also strips POI/transit clutter so the restaurant markers are the only things that stand out.
function styles() {
  const root = getComputedStyle(document.documentElement)
  const token = (name) => root.getPropertyValue(name).trim()

  const bg = token('--bg')
  const surface = token('--surface')
  const border = token('--border')
  const textMuted = token('--text-muted')
  const gold = token('--gold')
  const like = token('--like')

  return [
    { elementType: 'geometry', stylers: [{ color: bg }] },
    { elementType: 'labels.text.fill', stylers: [{ color: textMuted }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: surface }] },
    { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },

    { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
    { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
    { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },

    // Hide every default point-of-interest icon/label — gas stations, shops, transit stops —
    // then re-enable just parks (recolored) so green space still reads on the map.
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: like, visibility: 'on' }] },
    { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },

    { featureType: 'road', elementType: 'geometry', stylers: [{ color: surface }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: border }] },
    { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: gold }] },
    { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: border }] },
    { featureType: 'road.arterial', elementType: 'labels.text.fill', stylers: [{ color: textMuted }] },
    { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },

    { featureType: 'transit', stylers: [{ visibility: 'off' }] },

    { featureType: 'water', elementType: 'geometry', stylers: [{ color: border }] },
    { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: textMuted }] },
  ]
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  )
}

// Restaurant pins: the cuisine's emoji in a round pin, with its rank as a badge.
function decoratePin(pin, { index, cuisineEmoji }) {
  pin.innerHTML = `
    <div class="map-pin-circle">${escapeHtml(cuisineEmoji ?? '📍')}</div>
    <div class="map-pin-tail"></div>
    <div class="map-pin-badge">${index + 1}</div>
  `
}

function decorateUserPin(pin) {
  pin.innerHTML = '<div class="map-user-pin-dot"></div>'
}

// The draggable search point in "Adjust search area": a teardrop pin in the accent colour.
function pickerPin(getToken) {
  const accent = getToken('--accent')
  const surface = getToken('--surface')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="42" viewBox="0 0 34 42">
    <path d="M17 41C17 41 33 24.6 33 17C33 7.6 25.9 1 17 1C8.1 1 1 7.6 1 17C1 24.6 17 41 17 41Z" fill="${accent}" stroke="${surface}" stroke-width="2"/>
    <circle cx="17" cy="17" r="6" fill="${surface}"/>
  </svg>`
  return { url: `data:image/svg+xml;base64,${btoa(svg)}`, width: 34, height: 42, anchorX: 17, anchorY: 42 }
}

// What the restaurant map needs from this design (see core/components/RestaurantMap.jsx).
const map = { styles, decoratePin, decorateUserPin, pickerPin, ExpandHint }

export default map
