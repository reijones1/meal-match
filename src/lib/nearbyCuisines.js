import { cuisines } from '../data/cuisines'
import { roundPoint } from './distance'

// A cuisine only goes in the deck if at least this many restaurants of that kind are open now
// within the group's radius. Change it here.
export const MIN_NEARBY_RESTAURANTS = 3

const SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText'
const CONCURRENCY = 8
const MILES_PER_DEGREE_LAT = 69
// Text Search can only restrict to a rectangle, not a circle. A square with the same area as the
// circle (half-side = radius x sqrt(pi) / 2) over- and under-counts about equally.
const EQUAL_AREA_HALF_SIDE = 0.886

function viewportAround({ lat, lng }, radiusMiles) {
  const half = radiusMiles * EQUAL_AREA_HALF_SIDE
  const dLat = half / MILES_PER_DEGREE_LAT
  const dLng = half / (MILES_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180))
  return {
    rectangle: {
      low: { latitude: lat - dLat, longitude: lng - dLng },
      high: { latitude: lat + dLat, longitude: lng + dLng },
    },
  }
}

// The text of the query. It has to name the cuisine: with just "restaurant", Google ranks
// restaurants first and filters by type afterwards, which finds almost nothing.
const queryFor = (cuisine) => `${cuisine.searchTerm ?? cuisine.name} restaurant`

class QuotaError extends Error {}

async function postSearch(apiKey, body, fieldMask) {
  const res = await fetch(SEARCH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': fieldMask },
    body: JSON.stringify(body),
  })
  if (res.status === 429) throw new QuotaError('Google says the search quota is used up.')
  if (!res.ok) throw new Error(`Nearby check failed (${res.status})`)
  const json = await res.json()
  return json.places ?? []
}

// Cuisines with a Google place type: a free "IDs only" request (the field mask is only
// places.id). We only need to know if there are enough, so ask for exactly that many.
async function countTyped(apiKey, cuisine, viewport) {
  const places = await postSearch(
    apiKey,
    {
      textQuery: queryFor(cuisine),
      includedType: cuisine.placesType,
      strictTypeFiltering: true,
      openNow: true,
      locationRestriction: viewport,
      pageSize: MIN_NEARBY_RESTAURANTS,
    },
    'places.id',
  )
  return places.length
}

// The five cuisines Google has no type for: a paid (Pro) request, because confirming the result is
// really that cuisine needs its name and its type label. Only run when the cuisine is on the way
// into a deck.
async function countByName(apiKey, cuisine, viewport) {
  const places = await postSearch(
    apiKey,
    { textQuery: queryFor(cuisine), openNow: true, locationRestriction: viewport, pageSize: 10 },
    'places.id,places.displayName,places.primaryTypeDisplayName',
  )
  const pattern = new RegExp(cuisine.matchNames, 'i')
  return places.filter((p) => pattern.test(`${p.displayName?.text ?? ''} ${p.primaryTypeDisplayName?.text ?? ''}`)).length
}

// Checks which cuisines have enough open restaurants around one centre and radius. Lives in
// memory only (never in the database), and fails open: if Google can't be reached or the key is
// missing, every answer is "unknown" and the deck is built without filtering.
export function createNearbyChecker({ center, radiusMiles }) {
  const apiKey = import.meta.env.VITE_GOOGLE_PLACES_API_KEY
  const point = roundPoint(center)
  const viewport = viewportAround(point, radiusMiles)
  const counts = new Map() // cuisine id -> number found (undefined = unknown)
  let quotaHit = false
  let failures = 0

  async function check(cuisine) {
    if (!apiKey || quotaHit) return
    try {
      const n = cuisine.placesType ? await countTyped(apiKey, cuisine, viewport) : await countByName(apiKey, cuisine, viewport)
      counts.set(cuisine.id, n)
    } catch (err) {
      failures += 1
      if (err instanceof QuotaError) quotaHit = true
      console.warn('Nearby check skipped:', err.message)
    }
  }

  // The free checks, a few at a time.
  const typed = cuisines.filter((c) => c.placesType)
  const ready = (async () => {
    const queue = [...typed]
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        while (queue.length) await check(queue.shift())
      }),
    )
  })()

  const pending = new Map() // typeless cuisines being checked now

  return {
    center: point,
    radiusMiles,
    ready,
    // True once the free checks gave real answers for most cuisines (otherwise: don't filter).
    get usable() {
      return Boolean(apiKey) && !quotaHit && counts.size >= typed.length / 2
    },
    // true / false, or null when we don't know (so the caller keeps the cuisine).
    async qualifies(cuisine) {
      if (!this.usable) return null
      if (!counts.has(cuisine.id) && !cuisine.placesType) {
        if (!pending.has(cuisine.id)) pending.set(cuisine.id, check(cuisine))
        await pending.get(cuisine.id)
      }
      return counts.has(cuisine.id) ? counts.get(cuisine.id) >= MIN_NEARBY_RESTAURANTS : null
    },
    // How many of a mood's cuisines are known to qualify (typeless ones count as maybe-yes).
    qualifyingCount(moodId) {
      return cuisines
        .filter((c) => c.moods.includes(moodId))
        .filter((c) => !counts.has(c.id) || counts.get(c.id) >= MIN_NEARBY_RESTAURANTS).length
    },
    get failures() {
      return failures
    },
  }
}

// One checker per group, kept in memory for the session so the lobby's free checks are still
// there when the host's app builds step 2. Replaced when the centre moves well away or the radius changes.
// Each new one is about 32 searches. They're free, but they count towards Google's daily limit, so a
// group gets a few at most, however many people join and wherever they are.
const checkers = new Map()
const checkersMade = new Map() // group id -> how many so far
const MOVED_MILES = 1
const MAX_CHECKERS_PER_GROUP = 4

export function getNearbyChecker(groupId, { center, radiusMiles }) {
  if (!center || !import.meta.env.VITE_GOOGLE_PLACES_API_KEY) return null
  const existing = checkers.get(groupId)
  if (existing && existing.radiusMiles === radiusMiles && milesApart(existing.center, center) < MOVED_MILES) return existing
  const made = checkersMade.get(groupId) ?? 0
  if (existing && made >= MAX_CHECKERS_PER_GROUP) return existing
  checkersMade.set(groupId, made + 1)
  const next = createNearbyChecker({ center, radiusMiles })
  checkers.set(groupId, next)
  return next
}

export function peekNearbyChecker(groupId) {
  return checkers.get(groupId) ?? null
}

export function forgetNearbyChecker(groupId) {
  checkers.delete(groupId)
}

function milesApart(a, b) {
  const dLat = (a.lat - b.lat) * MILES_PER_DEGREE_LAT
  const dLng = (a.lng - b.lng) * MILES_PER_DEGREE_LAT * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(dLat, dLng)
}
