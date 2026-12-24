import { priceRank } from './priceLevel.js'

// `metricKey` is whichever "closeness" field is available — travel minutes once the
// Distance Matrix call resolves, straight-line miles as the fallback while that's still
// loading (or if it failed). Same normalization approach either way: normalize relative to
// what's actually in this result set, not a fixed scale, so both factors keep meaningful
// spread whether results are tightly clustered or spread out. Restaurants missing a value
// get a neutral 0.5 for that half of the score, so one missing rating/metric doesn't sink
// or boost them unfairly.
export function withBestScore(restaurants, metricKey = 'distanceMiles') {
  const ratings = restaurants.map((r) => r.rating).filter((v) => v != null)
  const metrics = restaurants.map((r) => r[metricKey]).filter((v) => v != null)

  const minRating = ratings.length ? Math.min(...ratings) : 0
  const maxRating = ratings.length ? Math.max(...ratings) : 5
  const minMetric = metrics.length ? Math.min(...metrics) : 0
  const maxMetric = metrics.length ? Math.max(...metrics) : 1

  return restaurants.map((r) => {
    const ratingScore =
      r.rating != null && maxRating > minRating ? (r.rating - minRating) / (maxRating - minRating) : 0.5
    const metricScore =
      r[metricKey] != null && maxMetric > minMetric ? 1 - (r[metricKey] - minMetric) / (maxMetric - minMetric) : 0.5

    return { ...r, bestScore: ratingScore * 0.5 + metricScore * 0.5 }
  })
}

export function sortByBest(restaurants) {
  return [...restaurants].sort((a, b) => b.bestScore - a.bestScore)
}

// Cheapest first, the better rated first at the same price, and places without a price last.
export function sortByCheapest(restaurants) {
  return [...restaurants].sort((a, b) => {
    const priceA = priceRank(a) ?? Infinity
    const priceB = priceRank(b) ?? Infinity
    if (priceA !== priceB) return priceA - priceB
    return (b.rating ?? 0) - (a.rating ?? 0)
  })
}

const VOTE_PLACES = 3

// One batch for the group's list: the best `count`, best first, then any of the three cheapest that aren't among
// them. Without those, a cheap place further down is gone before anyone can ask for it.
export function bestAndCheapest(restaurants, count) {
  const best = sortByBest(restaurants).slice(0, count)
  const cheapest = sortByCheapest(restaurants.filter((r) => priceRank(r) !== null)).slice(0, VOTE_PLACES)
  return [...best, ...cheapest.filter((r) => !best.includes(r))]
}

// The group's list is saved in order, and its first three places go to the vote, so the order is what the host's
// Best / Cheapest switch changes. Each place on a list in price order says so (`order`), which is how the other
// phones know, and remembers where it was (`bestRank`), which is how it gets back.
export function orderOf(restaurants) {
  return restaurants?.[0]?.order ?? 'best'
}

export function putInOrder(restaurants, order) {
  const ranked = restaurants.map((r, index) => ({ ...r, bestRank: r.bestRank ?? index }))
  if (order === 'cheapest') return sortByCheapest(ranked).map((r) => ({ ...r, order }))
  return ranked.sort((a, b) => a.bestRank - b.bestRank).map(({ bestRank: _bestRank, order: _order, ...r }) => r)
}

// Whether the switch would do anything: there are more places than the vote shows, and some have a price.
export function canOrderByPrice(restaurants) {
  return restaurants.length > VOTE_PLACES && restaurants.some((r) => priceRank(r) !== null)
}

// Group version of withBestScore: "closeness" is itself a blend of the group's average
// travel time and the single longest (worst-case) participant's time, weighted toward the
// average but still let a bad outlier drag the score down — so a restaurant that's a dream
// for most of the group but a nightmare for one person doesn't win purely on the average.
export function withGroupBestScore(restaurants) {
  const ratings = restaurants.map((r) => r.rating).filter((v) => v != null)
  const avgs = restaurants.map((r) => r.avgMinutes).filter((v) => v != null)
  const maxes = restaurants.map((r) => r.maxMinutes).filter((v) => v != null)

  const minRating = ratings.length ? Math.min(...ratings) : 0
  const maxRating = ratings.length ? Math.max(...ratings) : 5
  const minAvg = avgs.length ? Math.min(...avgs) : 0
  const maxAvg = avgs.length ? Math.max(...avgs) : 1
  const minMax = maxes.length ? Math.min(...maxes) : 0
  const maxMax = maxes.length ? Math.max(...maxes) : 1

  return restaurants.map((r) => {
    const ratingScore =
      r.rating != null && maxRating > minRating ? (r.rating - minRating) / (maxRating - minRating) : 0.5
    const avgScore = r.avgMinutes != null && maxAvg > minAvg ? 1 - (r.avgMinutes - minAvg) / (maxAvg - minAvg) : 0.5
    const worstScore = r.maxMinutes != null && maxMax > minMax ? 1 - (r.maxMinutes - minMax) / (maxMax - minMax) : 0.5
    const convenienceScore = avgScore * 0.6 + worstScore * 0.4

    return { ...r, bestScore: ratingScore * 0.5 + convenienceScore * 0.5 }
  })
}

export function sortByClosest(restaurants, metricKey = 'distanceMiles') {
  // Round so restaurants a hair apart on the metric are treated as "similar distance" and
  // broken by rating instead of by noise-level differences. Minutes are already coarse
  // enough (Google rounds them itself), so only miles need the extra rounding step.
  const bucketSize = metricKey === 'distanceMiles' ? 10 : 1

  return [...restaurants].sort((a, b) => {
    const bucketA = a[metricKey] != null ? Math.round(a[metricKey] * bucketSize) / bucketSize : Infinity
    const bucketB = b[metricKey] != null ? Math.round(b[metricKey] * bucketSize) / bucketSize : Infinity
    if (bucketA !== bucketB) return bucketA - bucketB
    return (b.rating ?? 0) - (a.rating ?? 0)
  })
}
