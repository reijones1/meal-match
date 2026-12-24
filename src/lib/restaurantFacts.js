import { formatDistance, milesBetween } from './distance.js'
import { describeOpenStatus } from './openingHours.js'
import { formatPrice } from './priceLevel.js'

const TRAVEL_WORD = { WALKING: 'walk', TRANSIT: 'by transit', DRIVING: 'drive' }

// Whose journeys a group's range of minutes covers. Not everyone shares their location, and those who don't
// aren't in it. Lists saved before `timedPeople` was added don't say.
function whoseJourneys(timedPeople) {
  if (timedPeople == null) return 'for the group'
  if (timedPeople === 0) return 'from the middle of the search'
  return timedPeople === 1 ? 'for one of you' : `for ${timedPeople} of you`
}

// The two lines under a restaurant's name, wherever it's shown: "9–14 min walk for 3 of you · ££" and
// "Rated 4.6 (812) · Open until 11 PM". The second is empty if nothing is known.
// `origin` is this phone's own location, if known: a group then sees "0.4 mi from you" first. It's a straight
// line worked out on the phone, because asking Google for one person's journey costs money.
export function describeRestaurant(restaurant, { travelMode, groupMode = false, origin = null }) {
  const { minMinutes, maxMinutes, timedPeople } = restaurant
  // "9–14 min walk for 3 of you" in a group; "12 min walk" on your own. Transit specifically has real routes
  // that just don't exist in some areas, so a missing duration there means "no transit option", not "we don't
  // know the distance", and it gets its own message instead of a straight-line distance.
  const travel =
    groupMode && minMinutes != null && maxMinutes != null
      ? [`${minMinutes === maxMinutes ? minMinutes : `${minMinutes}–${maxMinutes}`} min`, TRAVEL_WORD[travelMode], whoseJourneys(timedPeople)]
          .filter(Boolean)
          .join(' ')
      : restaurant.durationText
        ? `${restaurant.durationText} ${TRAVEL_WORD[travelMode] ?? ''}`.trim()
        : travelMode === 'TRANSIT'
          ? 'Transit not available'
          : formatDistance(restaurant.distanceMiles)
  const fromYou = groupMode && origin && restaurant.location && `${formatDistance(milesBetween(origin, restaurant.location))} from you`
  const rating =
    restaurant.rating != null &&
    `Rated ${restaurant.rating}${restaurant.reviewCount != null ? ` (${restaurant.reviewCount.toLocaleString()})` : ''}`
  const open = restaurant.openStatus && describeOpenStatus(restaurant.openStatus)

  return {
    travelAndPrice: [fromYou, travel, formatPrice(restaurant.priceLevel, restaurant.priceRange)].filter(Boolean).join(' · '),
    ratingAndHours: [rating, open].filter(Boolean).join(' · '),
  }
}
