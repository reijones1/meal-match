import ExpandHint from './screens/MapExpandHint'

// Google Maps `styles` for each theme: beige land and white roads in light ("Izakaya"),
// walnut land and low-contrast roads in dark ("Supper Club"). Points of interest, transit and
// local road labels are hidden so the restaurant pins are what stands out.
const SHARED = [
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
]

const LIGHT = [
  ...SHARED,
  { elementType: 'geometry', stylers: [{ color: '#eae2d3' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#3d3c39' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f6f1e7' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#dfd6c4' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#d8d0c1' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d8d0c1' }] },
]

const DARK = [
  ...SHARED,
  { elementType: 'geometry', stylers: [{ color: '#241e1a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#bbae9c' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1c1714' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#2a231e' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#332b25' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#2b241f' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#40362e' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#1c1714' }] },
]

function styles() {
  return document.documentElement.dataset.theme === 'dark' ? DARK : LIGHT
}

// Restaurant pins: numbered squares. #1 is mustard; a runner-up cuisine's preview is muted. In a shortlist (the
// group's vote) they all look the same.
function decoratePin(pin, { restaurant, index, muted, shortlist }) {
  if (muted) pin.classList.add('map-pin-muted')
  else if (index === 0 && !shortlist) pin.classList.add('map-pin-top')
  pin.textContent = String(index + 1)
  pin.setAttribute('aria-label', `${index + 1}. ${restaurant.name}`)
}

// The search centre: a hollow square (all in CSS).
function decorateUserPin(pin) {
  pin.setAttribute('aria-label', 'Search centre')
}

// Lobby map: each member as a round initial (you are mustard); the midpoint as a small label.
function decorateMemberPin(pin, { name, isSelf }) {
  pin.className = `member-pin${isSelf ? ' member-pin-self' : ''}`
  pin.textContent = ([...(name ?? '?').trim()][0] ?? '?').toUpperCase()
  pin.setAttribute('aria-label', isSelf ? `${name} (you)` : name)
}

function decorateMidpoint(pin) {
  pin.className = 'midpoint-pin'
  pin.textContent = 'Midpoint'
}

// The draggable search point in "Adjust search area": a mustard square.
function pickerPin(getToken) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <rect x="1" y="1" width="22" height="22" rx="2" fill="${getToken('--select')}" stroke="${getToken('--rule-strong')}" stroke-width="2"/>
  </svg>`
  return { url: `data:image/svg+xml;base64,${btoa(svg)}`, width: 24, height: 24, anchorX: 12, anchorY: 12 }
}

// What the restaurant map needs from this design (see core/components/RestaurantMap.jsx).
const map = { styles, decoratePin, decorateUserPin, decorateMemberPin, decorateMidpoint, pickerPin, ExpandHint }

export default map
