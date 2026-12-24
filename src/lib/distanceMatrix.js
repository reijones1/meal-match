import { ErrorForPeople } from './friendlyMessage.js'

const TIMEOUT_MS = 8000

// A misconfigured API key (e.g. the key's "API restrictions" allowlist doesn't include
// Distance Matrix) doesn't cleanly reject here — the library's own callback just never
// fires, so without this the caller would await forever instead of showing an error.
function withTimeout(promise, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new ErrorForPeople(message)), TIMEOUT_MS)),
  ])
}

// Uses the Maps JavaScript API's DistanceMatrixService (not the raw REST endpoint) so this
// runs entirely client-side with no CORS issues — Google's own script makes the request,
// the same reason the Places library is used instead of a raw fetch elsewhere in this app.
export async function getTravelTimes(origin, destinations, travelMode = 'WALKING') {
  if (destinations.length === 0) return []

  return withTimeout(fetchTravelTimes(origin, destinations, travelMode), 'Could not calculate travel times right now.')
}

async function fetchTravelTimes(origin, destinations, travelMode) {
  const { DistanceMatrixService, TravelMode } = await window.google.maps.importLibrary('routes')
  const service = new DistanceMatrixService()

  return new Promise((resolve, reject) => {
    service.getDistanceMatrix(
      {
        origins: [origin],
        destinations: destinations.map((d) => ({ lat: d.lat, lng: d.lng })),
        travelMode: TravelMode[travelMode],
        unitSystem: window.google.maps.UnitSystem.IMPERIAL,
        // Transit times depend on the schedule, not just the route, so this only makes sense
        // (and is only accepted by the API) alongside TRANSIT — "now" per how this was asked
        // for, rather than a fixed/arbitrary time.
        ...(travelMode === 'TRANSIT' ? { transitOptions: { departureTime: new Date() } } : {}),
      },
      (response, status) => {
        if (status !== 'OK') {
          reject(new ErrorForPeople('Could not calculate travel times right now.'))
          return
        }
        const elements = response?.rows?.[0]?.elements ?? []
        resolve(
          elements.map((el) =>
            // A restaurant with no transit route (or no data for driving/walking) comes back
            // as its own per-element non-OK status (e.g. ZERO_RESULTS) rather than failing the
            // whole request — treated as "no time for this one," not an error.
            el.status === 'OK'
              ? {
                  durationText: el.duration.text,
                  durationMinutes: Math.round(el.duration.value / 60),
                }
              : null,
          ),
        )
      },
    )
  })
}

// DistanceMatrixService caps how many origins/destinations fit in one request — chunking
// keeps every call under that regardless of group/candidate-list size, while still sending
// as few requests as possible (typically exactly one: a handful of participants times up to
// ~20 candidate restaurants is well within a single request's limits).
const MAX_ORIGINS_PER_REQUEST = 25
const MAX_DESTINATIONS_PER_REQUEST = 25

function chunk(items, size) {
  const chunks = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}

// The same question within a few minutes gets the same answer, from this page's memory only, like the searches in
// places.js. Google charges for every pair of places, and tapping between the cuisines asks again each time.
const MATRIX_CACHE_MS = 15 * 60 * 1000
const matrixCache = new Map()

// Batched multi-origin/multi-destination lookup — every participant's location as one
// "origins" list against every candidate restaurant as one "destinations" list, in as few
// Distance Matrix requests as the API's size limits require (see chunking above), rather than
// one request per participant or per restaurant. Returns `matrix[originIndex][destIndex]` as
// minutes (or null if that pair came back without a valid route).
export async function getGroupTravelTimeMatrix(origins, destinations, travelMode = 'WALKING') {
  if (origins.length === 0 || destinations.length === 0) return []
  const point = ({ lat, lng }) => [lat, lng]
  const key = JSON.stringify([travelMode, origins.map(point), destinations.map(point)])
  const hit = matrixCache.get(key)
  if (hit && Date.now() - hit.at < MATRIX_CACHE_MS) return hit.promise
  const promise = withTimeout(
    fetchGroupTravelTimeMatrix(origins, destinations, travelMode),
    'Could not calculate travel times right now.',
  )
  matrixCache.set(key, { at: Date.now(), promise })
  // One that failed or took too long must not be remembered, or trying again would just fail again.
  promise.catch(() => matrixCache.delete(key))
  return promise
}

async function fetchGroupTravelTimeMatrix(origins, destinations, travelMode) {
  const { DistanceMatrixService, TravelMode } = await window.google.maps.importLibrary('routes')
  const service = new DistanceMatrixService()

  function requestChunk(originChunk, destinationChunk) {
    return new Promise((resolve, reject) => {
      service.getDistanceMatrix(
        {
          origins: originChunk.map((o) => ({ lat: o.lat, lng: o.lng })),
          destinations: destinationChunk.map((d) => ({ lat: d.lat, lng: d.lng })),
          travelMode: TravelMode[travelMode],
          unitSystem: window.google.maps.UnitSystem.IMPERIAL,
          ...(travelMode === 'TRANSIT' ? { transitOptions: { departureTime: new Date() } } : {}),
        },
        (response, status) => {
          if (status !== 'OK') {
            reject(new ErrorForPeople('Could not calculate travel times right now.'))
            return
          }
          resolve(
            (response?.rows ?? []).map((row) =>
              row.elements.map((el) => (el.status === 'OK' ? Math.round(el.duration.value / 60) : null)),
            ),
          )
        },
      )
    })
  }

  const originChunks = chunk(origins, MAX_ORIGINS_PER_REQUEST)
  const destinationChunks = chunk(destinations, MAX_DESTINATIONS_PER_REQUEST)
  const matrix = origins.map(() => new Array(destinations.length).fill(null))

  let originOffset = 0
  for (const originChunk of originChunks) {
    let destinationOffset = 0
    for (const destinationChunk of destinationChunks) {
      const partial = await requestChunk(originChunk, destinationChunk)
      partial.forEach((row, i) => {
        row.forEach((minutes, j) => {
          matrix[originOffset + i][destinationOffset + j] = minutes
        })
      })
      destinationOffset += destinationChunk.length
    }
    originOffset += originChunk.length
  }

  return matrix
}
