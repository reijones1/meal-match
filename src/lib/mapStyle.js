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

export function getAppMapStyles() {
  return document.documentElement.dataset.theme === 'dark' ? DARK : LIGHT
}
