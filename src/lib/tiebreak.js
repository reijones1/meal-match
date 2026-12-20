import { sortByBest, withBestScore } from './ranking.js'
import { shuffleArray } from './shuffle.js'

// Pure rules for the restaurant head-to-head (no database, no Google), so they can be tested alone.

export const MAX_TIED_CUISINES = 4 // the screen shows at most this many tied cuisines
export const RESTAURANTS_PER_CUISINE = 3

// More than MAX_TIED_CUISINES tied: choose that many at random. `totalTied` lets the screen say so.
export function chooseTiedToShow(tiedNames) {
  const shown = tiedNames.length > MAX_TIED_CUISINES ? shuffleArray(tiedNames).slice(0, MAX_TIED_CUISINES) : [...tiedNames]
  return { shown, totalTied: tiedNames.length }
}

// The 3 restaurants to show. Travel times cost a Distance Matrix call per restaurant, so this
// ranks on what the search already has (rating, and straight-line distance) and only these get
// travel times afterwards.
export function pickTopRestaurants(candidates, count = RESTAURANTS_PER_CUISINE) {
  return sortByBest(withBestScore(candidates, 'distanceMiles')).slice(0, count)
}

const PRICE_ORDER = ['INEXPENSIVE', 'MODERATE', 'EXPENSIVE', 'VERY_EXPENSIVE']
const PRICE_SYMBOL = { INEXPENSIVE: '£', MODERATE: '££', EXPENSIVE: '£££', VERY_EXPENSIVE: '££££' }
const SEARCH_RESULT_CAP = 20 // Google returns at most this many from one search

// Numbers for the summary line, from every open place the search found nearby (not just the 3).
export function summariseCandidates(candidates, shown, rawCount) {
  const tiers = candidates.map((r) => PRICE_ORDER.indexOf(r.priceLevel)).filter((i) => i >= 0)
  const minutes = shown.map((r) => r.minMinutes).filter((m) => m != null)
  return {
    openCount: candidates.length,
    capped: rawCount >= SEARCH_RESULT_CAP,
    priceMin: tiers.length ? PRICE_ORDER[Math.min(...tiers)] : null,
    priceMax: tiers.length ? PRICE_ORDER[Math.max(...tiers)] : null,
    closestMinutes: minutes.length ? Math.min(...minutes) : null,
  }
}

const TRAVEL_PHRASE = {
  WALKING: (m) => `${m} min walk`,
  DRIVING: (m) => `${m} min drive`,
  TRANSIT: (m) => `${m} min by transit`,
  BICYCLING: (m) => `${m} min cycle`,
}

// "6 open nearby · £–££ · closest 8 min walk". Parts that aren't known are left out.
export function formatSummaryLine(summary, travelMode = 'WALKING') {
  if (!summary || summary.openCount == null) return ''
  const parts = [`${summary.openCount}${summary.capped ? '+' : ''} open nearby`]
  if (summary.priceMin) {
    const low = PRICE_SYMBOL[summary.priceMin]
    const high = PRICE_SYMBOL[summary.priceMax]
    parts.push(low === high ? low : `${low}–${high}`)
  }
  if (summary.closestMinutes != null) parts.push(`closest ${(TRAVEL_PHRASE[travelMode] ?? TRAVEL_PHRASE.WALKING)(summary.closestMinutes)}`)
  return parts.join(' · ')
}

// Counting the votes. Only people still in the group count, so someone who leaves mid-vote
// neither blocks the vote nor adds to a total. `votes` are { member_id, cuisine_name }.
export function tallyVotes(votes, memberIds) {
  const present = new Set(memberIds)
  const counted = votes.filter((v) => present.has(v.member_id))
  const counts = {}
  for (const v of counted) counts[v.cuisine_name] = (counts[v.cuisine_name] ?? 0) + 1
  const top = Math.max(0, ...Object.values(counts))
  return {
    voted: new Set(counted.map((v) => v.member_id)).size,
    total: present.size,
    allVoted: present.size > 0 && counted.length > 0 && [...present].every((id) => counted.some((v) => v.member_id === id)),
    leaders: top === 0 ? [] : Object.keys(counts).filter((name) => counts[name] === top),
  }
}
