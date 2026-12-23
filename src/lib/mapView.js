// Where to point a small map so that it shows every one of `points`, as { center, zoom } for Google Maps.
// Google's own fitBounds goes by the size it last measured, which is out of date just after the map has been made
// smaller. No Google code here, so it can be tested alone.

const TILE = 256 // at zoom 0 the whole world is one tile this wide; every zoom level doubles it

const toX = (lng) => (lng + 180) / 360
const toY = (lat) => {
  const sin = Math.sin((lat * Math.PI) / 180)
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)
}
const toLng = (x) => x * 360 - 180
const toLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI

// `padding` keeps the points clear of the edges, in pixels. `maxZoom` stops places next door to each other from
// filling the map with one street.
export function viewOf(points, { width, height }, { padding, maxZoom }) {
  const xs = points.map((p) => toX(p.lng))
  const ys = points.map((p) => toY(p.lat))
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const roomX = Math.max(1, width - padding.left - padding.right)
  const roomY = Math.max(1, height - padding.top - padding.bottom)

  const closest = Math.min(maxZoom, Math.log2(roomX / TILE / (right - left)), Math.log2(roomY / TILE / (bottom - top)))
  const zoom = Math.max(1, Math.floor(closest))
  const pixel = 1 / (TILE * 2 ** zoom)
  return {
    zoom,
    center: {
      lng: toLng((left + right) / 2 + ((padding.right - padding.left) / 2) * pixel),
      lat: toLat((top + bottom) / 2 + ((padding.bottom - padding.top) / 2) * pixel),
    },
  }
}
