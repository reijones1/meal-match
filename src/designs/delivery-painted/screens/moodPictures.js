// The painted mood backdrops. Each mood painting is split in two (scripts/split-mood-paintings.mjs):
// <id>-bg.webp is the painting with the food painted out, and <id>-food.webp is just the food on a
// transparent background. The background stays put; the food travels with the swipe card.
// moods.json says where the food sits in the painting, as fractions of its width and height.
import boxes from '../moods/moods.json'

const backgrounds = import.meta.glob('../moods/*-bg.webp', { eager: true, query: '?url', import: 'default' })
const foods = import.meta.glob('../moods/*-food.webp', { eager: true, query: '?url', import: 'default' })

export const moodIds = Object.keys(backgrounds).map((path) => path.match(/([^/]+)-bg\.webp$/)[1])
export const pictureFor = (id) => backgrounds[`../moods/${id}-bg.webp`] ?? null

// The food on its own: { url, box: { x, y, w, h } }, or null if the mood has none.
export function foodFor(id) {
  const url = foods[`../moods/${id}-food.webp`]
  return url && boxes[id] ? { url, box: boxes[id] } : null
}

export const hasMoodBackdrop = (id) => Boolean(pictureFor(id)) && Boolean(foodFor(id))
