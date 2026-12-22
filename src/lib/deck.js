import { cuisines } from '../data/cuisines'
import { moods } from '../data/moods'
import { MIN_ENABLED_CUISINES, MIN_ENABLED_MOODS } from './moodDeck'
import { fetchFoodItems } from './foodItems'
import { shuffleArray } from './shuffle'
import { DISHES_ENABLED } from './features'

export const CARD_TYPES = { CUISINES: 'cuisines', DISHES: 'dishes' }
export const DECK_SIZE_OPTIONS = [5, 10, 15]

export const DEFAULT_SETTINGS = {
  cardType: CARD_TYPES.CUISINES,
  deckSize: 15,
}

// Group rounds are two steps (six moods, then cuisines), so the size setting only counts the
// step 2 cuisines. 10 keeps a whole round close to the old single deck of 15.
// `offMoods` and `offCuisines` (ids) are what the host switched off in the group settings: nothing
// by default. `reactionsOn` is the Craving and Not tonight buttons: off unless the host wants them.
export const GROUP_DEFAULT_SETTINGS = { ...DEFAULT_SETTINGS, deckSize: 10, offMoods: [], offCuisines: [], reactionsOn: false }

// Anything no longer offered (dishes while they're switched off, or a size outside 5 to 15)
// falls back to the default instead of building an unexpected deck.
export function normalizeSettings(settings) {
  const cardType = settings.cardType === CARD_TYPES.DISHES && DISHES_ENABLED ? CARD_TYPES.DISHES : CARD_TYPES.CUISINES
  const deckSize = DECK_SIZE_OPTIONS.includes(settings.deckSize) ? settings.deckSize : DEFAULT_SETTINGS.deckSize
  // Group settings also carry what was switched off. Unknown ids are dropped, and a list that would
  // leave too few moods or cuisines on is ignored, so a round can always be built.
  const knownMoods = new Set(moods.map((m) => m.id))
  const knownCuisines = new Set(cuisines.map((c) => c.id))
  let offMoods = (settings.offMoods ?? []).filter((id) => knownMoods.has(id))
  let offCuisines = (settings.offCuisines ?? []).filter((id) => knownCuisines.has(id))
  if (moods.length - offMoods.length < MIN_ENABLED_MOODS) offMoods = []
  if (cuisines.length - offCuisines.length < MIN_ENABLED_CUISINES) offCuisines = []
  return { cardType, deckSize, offMoods, offCuisines, reactionsOn: settings.reactionsOn === true }
}

async function getPool(cardType) {
  if (cardType === CARD_TYPES.DISHES) {
    const items = await fetchFoodItems()
    return items.map((item) => ({
      id: item.id,
      name: item.name,
      emoji: item.emoji,
      description: item.description ?? '',
    }))
  }
  return cuisines.map((c) => ({
    id: c.id,
    name: c.name,
    emoji: c.emoji,
    description: c.description,
    taglines: c.taglines ?? [],
  }))
}

// Computes a fresh, randomized deck from settings. Used by solo mode, and by the group
// host at the moment they start a session — nobody else should call this for the same
// round, since two independent calls could sample two different subsets from the same pool.
//
// `qualifies(cuisine)` (solo mode, optional) is the nearby-restaurants check from
// src/lib/nearbyCuisines.js: async, true / false / null (null = unknown, keep). The deck is filled
// from the shuffled pool, skipping cuisines that come back false. If that would leave fewer than
// 2 cards, the filter is ignored.
export async function buildDeck(settings, { qualifies = null } = {}) {
  const { cardType, deckSize } = normalizeSettings(settings)
  const pool = shuffleArray(await getPool(cardType))
  if (!qualifies || cardType !== CARD_TYPES.CUISINES) return pool.slice(0, deckSize)

  const deck = []
  for (const item of pool) {
    if (deck.length >= deckSize) break
    if ((await qualifies(cuisines.find((c) => c.id === item.id))) !== false) deck.push(item)
  }
  return deck.length >= 2 ? deck : pool.slice(0, deckSize)
}

// Reconstructs the *exact* set of items the host's buildDeck() already chose (identified
// by name, matching how the rest of the app already references cuisines/dishes), so every
// group member votes on the same deck. Only the display order is re-shuffled per client —
// the set itself is fixed by `names`.
export async function resolveDeckItems(cardType, names) {
  const pool = await getPool(cardType)
  const nameSet = new Set(names)
  const matched = pool.filter((item) => nameSet.has(item.name))
  return shuffleArray(matched)
}
