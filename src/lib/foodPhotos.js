// Real food photos for the swipe deck, sourced from actual nearby restaurants — makes the
// deck feel appetizing instead of decorative. This is a deliberately lighter search than
// searchRestaurantsByCuisine: no opening-hours follow-up fetches, since all that's needed
// here is a handful of photos from the highest-rated nearby matches, not a full result shape.
const PHOTO_SEARCH_FIELDS = ['id', 'displayName', 'rating', 'photos']
const PHOTO_COUNT = 4
const PHOTO_MAX_WIDTH = 640
const SEARCH_RADIUS_METERS = 8000 // ~5 miles — generous since this only feeds card imagery

// Cached for the life of the page: a "Restart"/"Play again" (or a second cuisine card that
// happens to repeat) reuses whatever this session already fetched instead of re-hitting
// Places for a cuisine it's already looked up.
const photoCache = new Map() // cuisineName -> string[] (photo URLs)

async function searchCuisinePhotoUrls(cuisineName, location) {
  const apiKey = import.meta.env.VITE_GOOGLE_PLACES_API_KEY
  if (!apiKey) return []

  try {
    const { Place } = await window.google.maps.importLibrary('places')
    const { places } = await Place.searchByText({
      textQuery: `${cuisineName} restaurants`,
      fields: PHOTO_SEARCH_FIELDS,
      locationBias: { radius: SEARCH_RADIUS_METERS, center: location },
      maxResultCount: 10,
    })

    const ranked = [...places].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    const urls = []
    for (const place of ranked) {
      if (urls.length >= PHOTO_COUNT) break
      try {
        const url = place.photos?.[0]?.getURI({ maxWidth: PHOTO_MAX_WIDTH })
        if (url) urls.push(url)
      } catch {
        // A handful of places without a usable photo out of ten candidates is fine — just
        // move on rather than losing the whole lookup over one place's missing image.
      }
    }
    return urls
  } catch {
    // Deck cards fall back to the plain emoji treatment when this comes back empty — never
    // worth failing the whole deck build over a photo lookup.
    return []
  }
}

export async function getCuisinePhotoUrls(cuisineName, location) {
  if (photoCache.has(cuisineName)) return photoCache.get(cuisineName)
  const urls = await searchCuisinePhotoUrls(cuisineName, location)
  photoCache.set(cuisineName, urls)
  return urls
}
