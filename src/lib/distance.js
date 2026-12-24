const EARTH_RADIUS_MILES = 3958.8

function toRadians(degrees) {
  return (degrees * Math.PI) / 180
}

// Where a group's search starts unless the host picks somewhere else: the host's own location, or if
// they haven't shared one, that of the first person to join who has. null if nobody has.
// `members` are in the order they joined, with `lat` and `lng` for those who shared a location.
export function startingPointOf(members) {
  const located = members.filter((m) => m.lat != null && m.lng != null)
  const from = located.find((m) => m.is_host) ?? located[0]
  return from ? { lat: from.lat, lng: from.lng } : null
}

// 3 decimal places is roughly 100 m. Anything stored is rounded to this, here and again by the
// database, so the app never saves a more exact position than it needs.
export function roundCoord(value) {
  return Math.round(value * 1000) / 1000
}

export function roundPoint(point) {
  return { ...point, lat: roundCoord(point.lat), lng: roundCoord(point.lng) }
}

export function milesBetween(a, b) {
  const dLat = toRadians(b.lat - a.lat)
  const dLng = toRadians(b.lng - a.lng)
  const lat1 = toRadians(a.lat)
  const lat2 = toRadians(b.lat)

  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return EARTH_RADIUS_MILES * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export function formatDistance(miles) {
  if (miles < 0.1) return '< 0.1 mi'
  return `${miles.toFixed(1)} mi`
}

// Picking just one participant's travel time to display would be quietly misleading once
// people are coming from different places — a single "12 min" reads as one number for
// everyone. Once the spread is wide enough to matter, show it as a range instead.
const GROUP_TRAVEL_RANGE_THRESHOLD_MIN = 5

export function formatGroupTravelLabel(minMinutes, maxMinutes) {
  if (minMinutes == null || maxMinutes == null) return null
  if (maxMinutes - minMinutes <= GROUP_TRAVEL_RANGE_THRESHOLD_MIN) {
    return `${Math.round((minMinutes + maxMinutes) / 2)} min`
  }
  return `${minMinutes}-${maxMinutes} min depending on who's going`
}
