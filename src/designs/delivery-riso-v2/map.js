import ExpandHint from './screens/MapExpandHint'
import { travelLabel } from './travel'

function token(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

// Light map from the design tokens: warm grey land, white roads, almost no labels.
function styles() {
  return [
    { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { elementType: 'geometry', stylers: [{ color: token('--map-land') }] },
    { elementType: 'labels.text.fill', stylers: [{ color: token('--text-muted') }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: token('--map-road') }] },
    { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
    { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
    { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: token('--map-park') }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: token('--map-road') }] },
    { featureType: 'road', elementType: 'labels', stylers: [{ visibility: 'off' }] },
    { featureType: 'road.arterial', elementType: 'labels.text', stylers: [{ visibility: 'on' }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: token('--map-water') }] },
  ]
}

// Restaurant pins: numbered squares in the text colour; #1 in the accent with its travel time.
// A runner-up cuisine's preview is muted.
function decoratePin(pin, { restaurant, index, muted }) {
  const time = index === 0 && !muted ? travelLabel(restaurant) : null
  if (muted) pin.classList.add('map-pin-muted')
  else if (index === 0) pin.classList.add('map-pin-top')
  pin.textContent = time ? `1 · ${time}` : String(index + 1)
  pin.setAttribute('aria-label', `${index + 1}. ${restaurant.name}${time ? `, ${time}` : ''}`)
}

function decorateUserPin(pin) {
  pin.setAttribute('aria-label', 'Search centre')
}

// Lobby map: each member as a small initial avatar; the midpoint as a dark label.
function decorateMemberPin(pin, { name, isSelf }) {
  pin.className = `member-pin${isSelf ? ' member-pin-self' : ''}`
  pin.textContent = ([...(name ?? '?').trim()][0] ?? '?').toUpperCase()
  pin.setAttribute('aria-label', isSelf ? `${name} (you)` : name)
}

function decorateMidpoint(pin) {
  pin.className = 'midpoint-pin'
  pin.textContent = 'Midpoint'
}

// The draggable search point in "Adjust search area": a dark rounded square.
function pickerPin(getToken) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <rect x="1" y="1" width="22" height="22" rx="6" fill="${getToken('--text')}" stroke="${getToken('--bg')}" stroke-width="2"/>
  </svg>`
  return { url: `data:image/svg+xml;base64,${btoa(svg)}`, width: 24, height: 24, anchorX: 12, anchorY: 12 }
}

// What the maps need from this design (see core/components/RestaurantMap.jsx, MembersMap.jsx).
const map = { styles, decoratePin, decorateUserPin, decorateMemberPin, decorateMidpoint, pickerPin, ExpandHint }

export default map
