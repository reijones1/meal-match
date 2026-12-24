import { directionsUrl } from '../../../lib/mapsUrl'
import { formatDistance, milesBetween } from '../../../lib/distance'
import { travelLabel } from '../travel'

// The results' primary bar: directions to the selected restaurant (or #1), with its travel
// time on the right. `named` puts the restaurant on the button, for screens where its name may be scrolled away.
// In a group the time covers everyone, but the directions are for whoever taps, so it's their distance instead.
function DirectionsButton({ restaurant, origin, travelMode, named = false }) {
  if (!restaurant?.location) return null
  const inGroup = restaurant.minMinutes != null
  const time = inGroup && origin ? formatDistance(milesBetween(origin, restaurant.location)) : travelLabel(restaurant)
  return (
    <a
      className="btn btn-primary btn-split"
      href={directionsUrl(origin, restaurant.location, restaurant.id, travelMode)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Get directions to ${restaurant.name}${time ? `, ${time}` : ''}`}
    >
      <span className="btn-split-main">{named ? `Directions to ${restaurant.name}` : 'Get directions'}</span>
      {time && <span className="btn-split-detail">{time}</span>}
    </a>
  )
}

export default DirectionsButton
