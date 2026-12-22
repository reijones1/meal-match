import { cuisines } from '../data/cuisines.js'
import { moods } from '../data/moods.js'
import { shuffleArray } from './shuffle.js'

export const MAX_KEPT_MOODS = 3
export const MIN_VISIBLE_MOODS = 3
export const MIN_MOOD_CUISINES = 2 // a mood needs this many cuisines nearby to be offered
export const MIN_DECK_CARDS = 4 // step 2 is topped up to this many if the filter leaves fewer
export const MIXED_PER_MOOD = 2 // "nobody liked any mood": at most this many cuisines per mood

// What the host picked in settings for step 2: how many cards, and which cuisines must not come up.
// Remembered because the lobby (where they are chosen) is gone by the time step 2 is built. Also kept
// in sessionStorage, so a host who refreshes during step 1 doesn't lose them.
const STEP2_KEY = 'mealmatch-step2'
let step2 = { size: 10, offCuisines: [] }
try {
  step2 = { ...step2, ...JSON.parse(sessionStorage.getItem(STEP2_KEY)) }
} catch {
  // Nothing saved, or storage is blocked: the defaults above.
}
function rememberStep2(change) {
  step2 = { ...step2, ...change }
  try {
    sessionStorage.setItem(STEP2_KEY, JSON.stringify(step2))
  } catch {
    // Still remembered in memory, just not across a refresh.
  }
}
export const rememberStep2Size = (size) => rememberStep2({ size })
export const getStep2Size = () => step2.size
export const rememberOffCuisines = (ids) => rememberStep2({ offCuisines: [...ids] })
export const getOffCuisines = () => step2.offCuisines

export const MIN_ENABLED_MOODS = MIN_VISIBLE_MOODS // the host can't switch off so many that fewer stay on
export const MIN_ENABLED_CUISINES = 5 // same for cuisines (the smallest deck size)

// Mood cards use the same shape as cuisine cards, so the same swipe screen draws both. The card's
// `name` is the mood's title, which is what gets stored as the vote.
export const moodCard = (mood) => ({ id: mood.id, name: mood.title, emoji: mood.emoji, description: mood.subtitle, taglines: [] })

export function moodCardsFor(moodIds) {
  const wanted = new Set(moodIds)
  return moods.filter((m) => wanted.has(m.id)).map(moodCard)
}

export function resolveMoodItems(titles) {
  const wanted = new Set(titles)
  return shuffleArray(moods.filter((m) => wanted.has(m.title)).map(moodCard))
}

// Which moods to show in step 1. A mood is hidden if fewer than MIN_MOOD_CUISINES of its cuisines
// have enough restaurants nearby, but at least MIN_VISIBLE_MOODS always stay (the best ones).
// `countFor(moodId)` is how many of the mood's cuisines qualify; null means "don't filter".
//
// The host can also switch moods off (`offMoods`) and cuisines off (`offCuisines`). A mood that is
// switched off, or has no cuisine left switched on, isn't shown. If that would leave fewer than
// MIN_ENABLED_MOODS, the switched-off moods are ignored rather than starting a round with almost
// nothing to swipe on. With nothing switched off this is exactly the old behaviour.
export function chooseVisibleMoods(countFor, { offMoods = [], offCuisines = [] } = {}) {
  const hasCuisines = (id) => cuisines.some((c) => c.moods.includes(id) && !offCuisines.includes(c.id))
  let pool = moods.filter((m) => !offMoods.includes(m.id) && hasCuisines(m.id))
  if (pool.length < MIN_ENABLED_MOODS) pool = moods.filter((m) => hasCuisines(m.id))
  if (pool.length === 0) pool = moods
  if (!countFor) return pool.map((m) => m.id)
  const scored = shuffleArray(pool).map((m) => ({ id: m.id, count: countFor(m.id) }))
  const ok = scored.filter((m) => m.count >= MIN_MOOD_CUISINES)
  if (ok.length >= Math.min(MIN_VISIBLE_MOODS, pool.length)) return pool.filter((m) => ok.some((o) => o.id === m.id)).map((m) => m.id)
  const best = [...scored].sort((a, b) => b.count - a.count).slice(0, MIN_VISIBLE_MOODS)
  return pool.filter((m) => best.some((o) => o.id === m.id)).map((m) => m.id)
}

// Step 1 -> which moods the group keeps. `swipeRows` are the mood votes ({ cuisine_name: title, liked }).
//  - Moods at least half the group said yes to, up to MAX_KEPT_MOODS, most yes votes first
//    (a tie for the last place is decided at random).
//  - If none got half: the top 2 by yes votes (only ones with at least one yes).
//  - If nobody liked any mood: `mixed` is true and nothing is kept.
// `others` are the liked moods that weren't kept, best first, for topping up step 2.
export function chooseKeptMoods(swipeRows, groupSize) {
  const yes = new Map(moods.map((m) => [m.title, 0]))
  for (const row of swipeRows) if (row.liked && yes.has(row.cuisine_name)) yes.set(row.cuisine_name, yes.get(row.cuisine_name) + 1)

  // Shuffle first so that equal vote counts come out in a random order after the (stable) sort.
  const ranked = shuffleArray(moods)
    .map((m) => ({ id: m.id, yes: yes.get(m.title) }))
    .filter((m) => m.yes > 0)
    .sort((a, b) => b.yes - a.yes)

  if (ranked.length === 0) return { kept: [], others: [], mixed: true }
  const half = ranked.filter((m) => m.yes * 2 >= groupSize)
  const kept = (half.length > 0 ? half.slice(0, MAX_KEPT_MOODS) : ranked.slice(0, 2)).map((m) => m.id)
  const others = ranked.map((m) => m.id).filter((id) => !kept.includes(id))
  return { kept, others, mixed: false }
}

// Step 2's cuisines. Takes turns across the kept moods (a random cuisine from each in turn) so
// every mood is represented evenly, each cuisine only once, up to `size`. `qualifies(cuisine)`
// is async and returns true / false / null (null = unknown, keep it); pass null for no filter.
// If fewer than MIN_DECK_CARDS result, tops up from `others`. If the filter leaves under 2 cards in
// all, it's ignored.
export async function buildCuisineDeck({ kept, others = [], mixed = false, size, qualifies = null, offCuisines = [] }) {
  const allowed = cuisines.filter((c) => !offCuisines.includes(c.id))
  // Takes turns across `moodIds`, skipping cuisines `filter` rejects, until `limit` is reached.
  async function take(moodIds, limit, perMood, chosen, filter) {
    const queues = moodIds.map((id) => ({ left: shuffleArray(allowed.filter((c) => c.moods.includes(id))), used: 0 }))
    const picked = []
    let progressed = true
    while (picked.length < limit && progressed) {
      progressed = false
      for (const q of queues) {
        if (picked.length >= limit) break
        while (q.left.length && q.used < perMood) {
          const c = q.left.shift()
          if (chosen.has(c.id)) continue
          if (filter && (await filter(c)) === false) continue
          chosen.add(c.id)
          picked.push(c)
          q.used += 1
          progressed = true
          break
        }
      }
    }
    return picked
  }

  async function build(filter) {
    const chosen = new Set()
    if (mixed) return take(moods.map((m) => m.id), size, MIXED_PER_MOOD, chosen, filter)
    let deck = await take(kept, size, Infinity, chosen, filter)
    const want = Math.min(MIN_DECK_CARDS, size)
    if (deck.length < want && others.length) deck = deck.concat(await take(others, want - deck.length, Infinity, chosen, filter))
    return deck
  }

  let deck = await build(qualifies)
  let filtered = Boolean(qualifies)
  if (qualifies && deck.length < 2) {
    deck = await build(null)
    filtered = false
  }
  // Switching cuisines off can leave a kept mood with almost nothing: fill up from any that are on.
  // (Only then: with nothing switched off the deck is left exactly as the rules above built it.)
  if (offCuisines.length > 0 && deck.length < Math.min(MIN_DECK_CARDS, size)) {
    const have = new Set(deck.map((c) => c.id))
    const extra = shuffleArray(allowed.filter((c) => !have.has(c.id))).slice(0, Math.min(MIN_DECK_CARDS, size) - deck.length)
    deck = deck.concat(extra)
  }
  return { deck: shuffleArray(deck), filtered }
}
