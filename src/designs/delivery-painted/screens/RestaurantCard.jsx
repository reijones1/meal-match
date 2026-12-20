import { useState } from 'react'
import { formatDistance } from '../../../lib/distance'
import { directionsUrl, placeMapsUrl } from '../../../lib/mapsUrl'
import { formatPrice } from '../../../lib/priceLevel'
import { describeOpenStatus } from '../../../lib/openingHours'
import { DirectionsIcon, MapPinIcon } from './icons'

const TRAVEL_WORD = { WALKING: 'walk', TRANSIT: 'by transit', DRIVING: 'drive' }

function RestaurantCard({ restaurant, index, active, onSelect, userLocation, travelMode, groupMode = false }) {
  const [imageFailed, setImageFailed] = useState(false)
  const showPhoto = restaurant.photoUrl && !imageFailed
  // Transit specifically has real routes that just don't exist in some areas — a missing
  // duration there means "no transit option," not "we don't know the distance," so it gets
  // its own message instead of quietly falling back to a straight-line-miles reading that
  // has nothing to do with transit.
  const travelReading =
    restaurant.durationText ?? (travelMode === 'TRANSIT' ? 'Transit not available' : formatDistance(restaurant.distanceMiles))

  function handleSelect() {
    onSelect?.(restaurant.id)
  }

  function handleKeyDown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    handleSelect()
  }

  // Both action buttons stop the click from also selecting the card underneath them.
  function handleDirectionsClick(event) {
    event.stopPropagation()
    window.open(directionsUrl(userLocation, restaurant.location, restaurant.id, travelMode), '_blank', 'noopener,noreferrer')
  }

  function handleViewOnMapsClick(event) {
    event.stopPropagation()
  }

  // "9–14 min for everyone" in a group; "12 min walk" on your own.
  const travelLine =
    groupMode && restaurant.minMinutes != null && restaurant.maxMinutes != null
      ? `${restaurant.minMinutes === restaurant.maxMinutes ? restaurant.minMinutes : `${restaurant.minMinutes}–${restaurant.maxMinutes}`} min for everyone`
      : restaurant.durationText
        ? `${restaurant.durationText} ${TRAVEL_WORD[travelMode] ?? ''}`.trim()
        : travelReading
  const price = formatPrice(restaurant.priceLevel, restaurant.priceRange)
  const details = [
    restaurant.rating != null &&
      `Rated ${restaurant.rating}${restaurant.reviewCount != null ? ` (${restaurant.reviewCount.toLocaleString()})` : ''}`,
    restaurant.openStatus && describeOpenStatus(restaurant.openStatus),
  ].filter(Boolean)

  return (
    <div
      className={`restaurant-item${index === 0 ? " restaurant-item-featured" : ""}${active ? " restaurant-item-active" : ""}`}
      role="button"
      tabIndex={0}
      aria-pressed={Boolean(active)}
      onClick={handleSelect}
      onKeyDown={handleKeyDown}
    >
      {index != null && <span className="restaurant-index">{index + 1}</span>}

      <div className="restaurant-photo">
        {showPhoto && <img src={restaurant.photoUrl} alt="" loading="lazy" onError={() => setImageFailed(true)} />}
      </div>

      <div className="restaurant-info">
        <span className="restaurant-name">{restaurant.name}</span>
        <span className="restaurant-meta">{[travelLine, price].filter(Boolean).join(' · ')}</span>
        {details.length > 0 && <span className="restaurant-rating">{details.join(' · ')}</span>}
        <span className="restaurant-address">{restaurant.address}</span>
      </div>

      <div className="restaurant-actions">
        {restaurant.location && (
          <button
            type="button"
            className="restaurant-directions"
            onClick={handleDirectionsClick}
            aria-label={`Get directions to ${restaurant.name}`}
            title="Directions"
          >
            <DirectionsIcon />
          </button>
        )}
        <a
          className="restaurant-view-maps"
          href={placeMapsUrl(restaurant.id, restaurant.name)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleViewOnMapsClick}
          aria-label={`View ${restaurant.name} on Google Maps`}
          title="View on Maps"
        >
          <MapPinIcon />
        </a>
      </div>
    </div>
  )
}

export default RestaurantCard
