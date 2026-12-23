import { formatDistance } from './distance.js'
import { describeOpenStatus } from './openingHours.js'
import { formatPrice } from './priceLevel.js'

const TRAVEL_WORD = { WALKING: 'walk', TRANSIT: 'by transit', DRIVING: 'drive' }

// The two lines under a restaurant's name, wherever it's shown: "9–14 min for everyone · ££" and
// "Rated 4.6 (812) · Open until 11 PM". The second is empty if nothing is known.
export function describeRestaurant(restaurant, { travelMode, groupMode = false }) {
  const { minMinutes, maxMinutes } = restaurant
  // "9–14 min for everyone" in a group; "12 min walk" on your own. Transit specifically has real routes
  // that just don't exist in some areas, so a missing duration there means "no transit option", not "we don't
  // know the distance", and it gets its own message instead of a straight-line distance.
  const travel =
    groupMode && minMinutes != null && maxMinutes != null
      ? `${minMinutes === maxMinutes ? minMinutes : `${minMinutes}–${maxMinutes}`} min for everyone`
      : restaurant.durationText
        ? `${restaurant.durationText} ${TRAVEL_WORD[travelMode] ?? ''}`.trim()
        : travelMode === 'TRANSIT'
          ? 'Transit not available'
          : formatDistance(restaurant.distanceMiles)
  const rating =
    restaurant.rating != null &&
    `Rated ${restaurant.rating}${restaurant.reviewCount != null ? ` (${restaurant.reviewCount.toLocaleString()})` : ''}`
  const open = restaurant.openStatus && describeOpenStatus(restaurant.openStatus)

  return {
    travelAndPrice: [travel, formatPrice(restaurant.priceLevel, restaurant.priceRange)].filter(Boolean).join(' · '),
    ratingAndHours: [rating, open].filter(Boolean).join(' · '),
  }
}
