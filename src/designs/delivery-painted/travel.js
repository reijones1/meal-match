// Short travel time for a restaurant: "7 min" or "9–14 min" (group: everyone's range).
export function travelLabel(restaurant) {
  if (!restaurant) return null
  const { minMinutes, maxMinutes, durationMinutes } = restaurant
  if (minMinutes != null && maxMinutes != null) {
    return minMinutes === maxMinutes ? `${minMinutes} min` : `${minMinutes}–${maxMinutes} min`
  }
  return durationMinutes != null ? `${durationMinutes} min` : null
}
