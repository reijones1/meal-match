import ExpandHint from './screens/MapExpandHint'
import { travelLabel } from './travel'

// Light map: warm grey land, white roads, almost no labels, so the pins carry the map.
const STYLES = [
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'geometry', stylers: [{ color: '#e9e7e1' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#545454' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#dfddd5' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.arterial', elementType: 'labels.text', stylers: [{ visibility: 'on' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d6dde0' }] },
]

function styles() {
  return STYLES
}

// Numbered squares in the text colour; #1 in the accent, with its travel time on the pin.
// A runner-up cuisine's preview is muted. In a shortlist (the group's vote) they all look the same.
function decoratePin(pin, { restaurant, index, muted, shortlist }) {
  const top = index === 0 && !muted && !shortlist
  const time = top ? travelLabel(restaurant) : null
  if (muted) pin.classList.add('map-pin-muted')
  else if (top) pin.classList.add('map-pin-top')
  pin.textContent = time ? `1 · ${time}` : String(index + 1)
  pin.setAttribute('aria-label', `${index + 1}. ${restaurant.name}${time ? `, ${time}` : ''}`)
}

function decorateUserPin(pin) {
  pin.setAttribute('aria-label', 'Search centre')
}

// Lobby map: each member as a round initial (you are dark); the midpoint as a small label.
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
    <rect x="1" y="1" width="22" height="22" rx="6" fill="${getToken('--text')}" stroke="#ffffff" stroke-width="2"/>
  </svg>`
  return { url: `data:image/svg+xml;base64,${btoa(svg)}`, width: 24, height: 24, anchorX: 12, anchorY: 12 }
}

// What the restaurant map needs from this design (see core/components/RestaurantMap.jsx).
const map = { styles, decoratePin, decorateUserPin, decorateMemberPin, decorateMidpoint, pickerPin, ExpandHint }

export default map
