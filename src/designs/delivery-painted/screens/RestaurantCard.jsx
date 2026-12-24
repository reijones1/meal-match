import { useState } from 'react'
import { directionsUrl, placeMapsUrl } from '../../../lib/mapsUrl'
import { describeRestaurant } from '../../../lib/restaurantFacts'
import { DirectionsIcon, MapPinIcon } from './icons'

// `userLocation` is where directions start, which on the big group map is the middle of the search. `origin` is this
// phone's own location, for "0.4 mi from you"; leave it out where that isn't known.
function RestaurantCard({ restaurant, index, active, onSelect, userLocation, origin = null, travelMode, groupMode = false }) {
  const [imageFailed, setImageFailed] = useState(false)
  const showPhoto = restaurant.photoUrl && !imageFailed
  const { travelAndPrice, ratingAndHours } = describeRestaurant(restaurant, { travelMode, groupMode, origin })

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
        <span className="restaurant-meta">{travelAndPrice}</span>
        {ratingAndHours && <span className="restaurant-rating">{ratingAndHours}</span>}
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
