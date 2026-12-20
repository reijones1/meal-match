// The painted mood backdrops. They are the same pictures design 2 (meal-match) uses, so they are
// loaded from its folder instead of being copied: one tall painting per mood, named by mood id.
const pictures = import.meta.glob('../../meal-match/moods/*.jpg', { eager: true, query: '?url', import: 'default' })

export const moodIds = Object.keys(pictures).map((path) => path.match(/([^/]+)\.jpg$/)[1])
export const pictureFor = (id) => pictures[`../../meal-match/moods/${id}.jpg`] ?? null

export const hasMoodBackdrop = (id) => Boolean(pictureFor(id))
