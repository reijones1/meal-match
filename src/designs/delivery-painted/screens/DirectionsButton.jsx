import { directionsUrl } from '../../../lib/mapsUrl'
import { travelLabel } from '../travel'

// The results' primary bar: directions to the selected restaurant (or #1), with its travel
// time on the right.
function DirectionsButton({ restaurant, origin, travelMode }) {
  if (!restaurant?.location) return null
  const time = travelLabel(restaurant)
  return (
    <a
      className="btn btn-primary btn-split"
      href={directionsUrl(origin, restaurant.location, restaurant.id, travelMode)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Get directions to ${restaurant.name}${time ? `, ${time}` : ''}`}
    >
      <span>Get directions</span>
      {time && <span className="btn-split-detail">{time}</span>}
    </a>
  )
}

export default DirectionsButton
