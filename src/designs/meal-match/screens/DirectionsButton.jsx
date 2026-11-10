import { directionsUrl } from '../../../lib/mapsUrl'
import { ArrowRightIcon } from './icons'

// The results screen's primary action: directions to the selected restaurant, or the #1 one.
function DirectionsButton({ restaurant, origin, travelMode }) {
  if (!restaurant?.location) return null
  return (
    <div className="sticky-cta">
      <a
        className="btn btn-primary"
        href={directionsUrl(origin, restaurant.location, restaurant.id, travelMode)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Get directions to ${restaurant.name}`}
      >
        Get directions <ArrowRightIcon />
      </a>
    </div>
  )
}

export default DirectionsButton
