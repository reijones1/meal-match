// A stand-in for Google Maps, used only when taking the How it works pictures, so taking them costs
// nothing and can't use up the daily quota. It answers the few calls the app makes with made-up Thai
// restaurants, walking times worked out from the distance, and a simple drawn map of central London
// in the live design's map colours. It runs inside the page (Playwright's addInitScript), so
// everything it needs has to be inside the function.
export function pretendGoogle() {
  const PLACES = [
    { name: 'The Lemongrass Room', picture: 'thai', at: [51.5142, -0.1187], rating: 4.7, reviews: 1284, price: 'INEXPENSIVE', closes: [22, 30] },
    { name: 'Basil & Smoke', picture: 'malaysian', at: [51.5098, -0.1232], rating: 4.6, reviews: 862, price: 'MODERATE', closes: [23, 0] },
    { name: 'Little Mango Tree', picture: 'indonesian', at: [51.5159, -0.1135], rating: 4.5, reviews: 517, price: 'MODERATE', closes: [22, 0] },
    { name: 'Chilli & Lime Kitchen', picture: 'burmese', at: [51.5172, -0.1229], rating: 4.4, reviews: 391, price: 'INEXPENSIVE', closes: [22, 0] },
    { name: 'The Papaya Table', picture: 'vietnamese', at: [51.5131, -0.1262], rating: 4.3, reviews: 238, price: 'EXPENSIVE', closes: [23, 0] },
  ]
  // The Thames, roughly, and some parks: [lat, lng].
  const RIVER = [[51.478, -0.15], [51.484, -0.131], [51.49, -0.1235], [51.5, -0.1225], [51.5065, -0.1205], [51.5098, -0.1135], [51.5103, -0.104], [51.5085, -0.095], [51.5065, -0.084], [51.504, -0.072], [51.5, -0.055]]
  const PARKS = [[51.5025, -0.1345, 0.0032, 0.0125], [51.5165, -0.1165, 0.0014, 0.0032], [51.5235, -0.1215, 0.0016, 0.0024], [51.5045, -0.1165, 0.001, 0.002]]

  const SVG = 'http://www.w3.org/2000/svg'
  const world = ([lat, lng], zoom) => {
    const size = 256 * 2 ** zoom
    const sin = Math.sin((lat * Math.PI) / 180)
    return { x: ((lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size }
  }
  const metres = (a, b) =>
    Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180))

  class Map {
    constructor(div, { center, zoom }) {
      Object.assign(this, { div, center, zoom, overlays: new Set() })
      div.style.cssText += ';position:relative;overflow:hidden;background:#e9e7e1'
      this.drawing = document.createElementNS(SVG, 'svg')
      this.drawing.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%')
      this.pane = document.createElement('div')
      this.pane.style.cssText = 'position:absolute;inset:0'
      div.append(this.drawing, this.pane)
      new ResizeObserver(() => this.redraw()).observe(div)
    }
    toPixel(point) {
      const c = world([this.center.lat, this.center.lng], this.zoom)
      const p = world([point.lat, point.lng], this.zoom)
      return { x: p.x - c.x + this.div.clientWidth / 2, y: p.y - c.y + this.div.clientHeight / 2 }
    }
    redraw() {
      const at = (lat, lng) => {
        const { x, y } = this.toPixel({ lat, lng })
        return `${x.toFixed(1)},${y.toFixed(1)}`
      }
      const scale = 2 ** (this.zoom - 14)
      const line = (points, width, colour) =>
        `<polyline points="${points.map((p) => at(...p)).join(' ')}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`
      let out = ''
      for (const [lat, lng, h, w] of PARKS) {
        const corners = [[lat, lng], [lat + h * 0.15, lng + w], [lat - h, lng + w * 0.95], [lat - h * 0.9, lng + w * 0.05]]
        out += `<polygon points="${corners.map((p) => at(...p)).join(' ')}" fill="#dfddd5"/>`
      }
      // Slightly crooked streets: every fourth one is a main road.
      for (let i = -24; i <= 24; i++) {
        const width = (i % 4 === 0 ? 7 : 2.5) * Math.max(scale, 0.6)
        const bend = Math.sin(i * 2.3) * 0.0009
        const lat = 51.511 + i * 0.0017
        const lng = -0.117 + i * 0.0027
        out += line([[lat - 0.006, -0.19], [lat + bend, -0.13], [lat + 0.002 - bend, -0.1], [lat + 0.007, -0.04]], width, '#fff')
        out += line([[51.55, lng - 0.008], [51.52, lng + bend * 2], [51.505, lng + 0.002], [51.47, lng + 0.007]], width, '#fff')
      }
      out += line(RIVER, 40 * scale, '#d6dde0')
      // Bridges over the river.
      for (const [a, b] of [[[51.5012, -0.1262], [51.5005, -0.1185]], [[51.5108, -0.1192], [51.5062, -0.1147]], [[51.5128, -0.1042], [51.5072, -0.1045]], [[51.5112, -0.0958], [51.5058, -0.0935]]])
        out += line([a, b], 5 * Math.max(scale, 0.6), '#fff')
      this.drawing.innerHTML = out
      this.overlays.forEach((o) => o.draw())
    }
    setCenter(center) {
      this.center = center
      this.redraw()
    }
    setZoom(zoom) {
      this.zoom = zoom
      this.redraw()
    }
    fitBounds({ points }, padding) {
      const lats = points.map((p) => p.lat)
      const lngs = points.map((p) => p.lng)
      const [n, s, e, w] = [Math.max(...lats), Math.min(...lats), Math.max(...lngs), Math.min(...lngs)]
      this.center = { lat: (n + s) / 2, lng: (e + w) / 2 }
      for (this.zoom = 16; this.zoom > 10; this.zoom -= 0.25) {
        const a = world([n, w], this.zoom)
        const b = world([s, e], this.zoom)
        if (b.x - a.x <= this.div.clientWidth - padding * 2 && b.y - a.y <= this.div.clientHeight - padding * 2) break
      }
      this.redraw()
    }
    panTo(center) {
      this.setCenter(center)
    }
    setOptions() {}
  }

  class OverlayView {
    setMap(map) {
      if (this.map) {
        this.map.overlays.delete(this)
        this.onRemove()
      }
      this.map = map
      if (!map) return
      this.onAdd()
      map.overlays.add(this)
      this.draw()
    }
    getPanes() {
      return { overlayMouseTarget: this.map.pane }
    }
    getProjection() {
      return { fromLatLngToDivPixel: (point) => this.map.toPixel(point) }
    }
  }

  class LatLngBounds {
    points = []
    extend(point) {
      this.points.push(point)
    }
  }

  // It's always 7 pm at these restaurants, so they're open whenever the pictures are taken.
  const now = new Date()
  const utcOffsetMinutes = 19 * 60 - (now.getUTCHours() * 60 + now.getUTCMinutes())
  const Place = {
    searchByText: async () => ({
      places: PLACES.map((p, i) => ({
        id: `made-up-${i + 1}`,
        displayName: p.name,
        rating: p.rating,
        userRatingCount: p.reviews,
        formattedAddress: `${i + 1} Example Street, London`,
        location: { lat: () => p.at[0], lng: () => p.at[1] },
        priceLevel: p.price,
        // The app's own food paintings stand in for photos, which can show real people.
        photos: [{ getURI: () => `/src/designs/delivery-painted/cuisines/${p.picture}.jpg` }],
        businessStatus: 'OPERATIONAL',
        utcOffsetMinutes,
        regularOpeningHours: {
          periods: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
            open: { day, hour: 12, minute: 0 },
            close: { day, hour: p.closes[0], minute: p.closes[1] },
          })),
        },
      })),
    }),
  }

  class DistanceMatrixService {
    getDistanceMatrix({ origins, destinations }, done) {
      const element = (a, b) => {
        const minutes = Math.max(2, Math.round((metres(a, b) * 1.25) / 80))
        return { status: 'OK', duration: { text: `${minutes} mins`, value: minutes * 60 } }
      }
      done({ rows: origins.map((a) => ({ elements: destinations.map((b) => element(a, b)) })) }, 'OK')
    }
  }

  const maps = {
    Map,
    OverlayView,
    LatLngBounds,
    Place,
    DistanceMatrixService,
    TravelMode: { WALKING: 'WALKING', TRANSIT: 'TRANSIT', DRIVING: 'DRIVING' },
    UnitSystem: { IMPERIAL: 1 },
  }
  maps.importLibrary = async () => maps
  window.google = { maps }

  // What Gemini says about each place in the vote, instead of asking the describe-place server.
  const DESCRIPTIONS = ['Small, busy noodle and curry house\nOrder the green curry\nLively, good for groups', 'Smart Thai grill with open kitchen\nOrder the smoked duck\nCalm, good for a long catch-up', 'Family-run Thai café\nOrder the mango sticky rice\nRelaxed and quick']
  const real = window.fetch
  let asked = 0
  window.fetch = async (url, options) => {
    if (!String(url?.url ?? url).includes('/functions/v1/describe-place')) return real(url, options)
    return Response.json({ text: DESCRIPTIONS[asked++ % DESCRIPTIONS.length], sources: [{ name: 'Google Maps page', url: 'https://maps.google.com/' }] })
  }
}
