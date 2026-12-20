import { cuisines } from '../data/cuisines'
import { getOpenStatus } from './openingHours'

const FIELDS = [
  'id',
  'displayName',
  'rating',
  'userRatingCount',
  'formattedAddress',
  'location',
  'priceLevel',
  'priceRange',
  'photos',
  'regularOpeningHours',
  'businessStatus',
  'utcOffsetMinutes',
]

const HOURS_FIELDS = ['regularOpeningHours', 'businessStatus', 'utcOffsetMinutes']

function getPhotoUrl(place) {
  try {
    return place.photos?.[0]?.getURI({ maxWidth: 400 }) ?? null
  } catch {
    return null
  }
}

// Text Search normally returns these fields directly, but falls back to a per-place Place
// Details fetch (fetchFields) for any result that came back without them, rather than
// treating that place's hours as unavailable when one extra request would resolve it.
async function ensureHoursFields(place) {
  if (place.regularOpeningHours !== undefined) return
  try {
    await place.fetchFields({ fields: HOURS_FIELDS })
  } catch {
    // Leave fields unset — getOpenStatus treats that as "hours unavailable", not "closed".
  }
}

const MILES_TO_METERS = 1609.34

// One search per cuisine, centre and radius is kept for a few minutes in this browser's memory (never
// stored anywhere else). The host's head-to-head previews search for each tied cuisine; when one
// wins, the results screen asks for the same search and gets this one back instead of paying again.
const SEARCH_CACHE_MS = 15 * 60 * 1000
const searchCache = new Map()

export function searchRestaurantsByCuisine(cuisineName, center, radiusMiles) {
  const key = `${cuisineName}|${center.lat.toFixed(3)}|${center.lng.toFixed(3)}|${radiusMiles}`
  const hit = searchCache.get(key)
  if (hit && Date.now() - hit.at < SEARCH_CACHE_MS) return hit.promise
  const promise = runSearch(cuisineName, center, radiusMiles)
  searchCache.set(key, { at: Date.now(), promise })
  // A failed search must not be remembered, or retrying would just fail again.
  promise.catch(() => searchCache.delete(key))
  return promise
}

async function runSearch(cuisineName, { lat, lng }, radiusMiles) {
  const apiKey = import.meta.env.VITE_GOOGLE_PLACES_API_KEY
  if (!apiKey) {
    throw new Error(
      'Missing Google Places API key. Add VITE_GOOGLE_PLACES_API_KEY to a .env.local file and restart the dev server.',
    )
  }

  const { Place } = await window.google.maps.importLibrary('places')

  const { places } = await Place.searchByText({
    // Some cuisines search better under another name (e.g. Poke -> "poke bowl"): see searchTerm.
    textQuery: `${cuisines.find((c) => c.name === cuisineName)?.searchTerm ?? cuisineName} restaurants`,
    fields: FIELDS,
    // locationBias only *biases* ranking toward this circle — Google can still return
    // results outside it, so callers additionally filter by real distance afterward.
    locationBias: { radius: radiusMiles * MILES_TO_METERS, center: { lat, lng } },
    maxResultCount: 20,
  })

  return Promise.all(
    places.map(async (place) => {
      await ensureHoursFields(place)
      const openStatus = await getOpenStatus(place)

      return {
        id: place.id,
        name: place.displayName,
        rating: place.rating ?? null,
        reviewCount: place.userRatingCount ?? null,
        address: place.formattedAddress ?? 'Address unavailable',
        location: place.location ? { lat: place.location.lat(), lng: place.location.lng() } : null,
        priceLevel: place.priceLevel ?? null,
        priceRange: place.priceRange ?? null,
        photoUrl: getPhotoUrl(place),
        openStatus,
      }
    }),
  )
}

// The `delivery` field isn't exposed through the JS Places library's own Place class at all
// (neither the initial `fields` mask nor a follow-up `fetchFields` call recognizes it —
// confirmed live, both reject it as "Unknown fields requested") — only the plain REST
// endpoint returns it, so this hits that directly instead of going through the SDK. Used only
// for delivery-mode results, since fetching it for every restaurant in the (far more common)
// eat-in flow would be pure wasted cost.
export async function fetchDeliveryFlag(placeId) {
  const apiKey = import.meta.env.VITE_GOOGLE_PLACES_API_KEY
  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
      headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'delivery' },
    })
    if (!res.ok) return false
    const body = await res.json()
    return body.delivery === true
  } catch {
    return false
  }
}
