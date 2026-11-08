import { cuisines } from '../data/cuisines'
import { fetchFoodItems } from './foodItems'
import { shuffleArray } from './shuffle'
import { DISHES_ENABLED } from './features'

export const CARD_TYPES = { CUISINES: 'cuisines', DISHES: 'dishes' }
export const DECK_SIZE_OPTIONS = [5, 10, 15]

export const DEFAULT_SETTINGS = {
  cardType: CARD_TYPES.CUISINES,
  deckSize: 15,
}

// Anything no longer offered (dishes while they're switched off, or a size outside 5 to 15)
// falls back to the default instead of building an unexpected deck.
export function normalizeSettings(settings) {
  const cardType = settings.cardType === CARD_TYPES.DISHES && DISHES_ENABLED ? CARD_TYPES.DISHES : CARD_TYPES.CUISINES
  const deckSize = DECK_SIZE_OPTIONS.includes(settings.deckSize) ? settings.deckSize : DEFAULT_SETTINGS.deckSize
  return { cardType, deckSize }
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
export async function buildDeck(settings) {
  const { cardType, deckSize } = normalizeSettings(settings)
  const pool = await getPool(cardType)
  return shuffleArray(pool).slice(0, deckSize)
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
