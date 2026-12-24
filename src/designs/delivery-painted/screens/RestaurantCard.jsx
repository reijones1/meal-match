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
      onClick={handleSelect}
    >
      {index != null && <span className="restaurant-index">{index + 1}</span>}

      <div className="restaurant-photo">
        {showPhoto && <img src={restaurant.photoUrl} alt="" loading="lazy" onError={() => setImageFailed(true)} />}
      </div>

      <div className="restaurant-info">
        {/* The whole card can be tapped. For a keyboard or a screen reader it's the name, a button of its own beside
            the other two: a button around them would swallow their key presses. Its click is the card's. */}
        <button type="button" className="restaurant-name restaurant-select" aria-pressed={Boolean(active)}>
          {restaurant.name}
        </button>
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
