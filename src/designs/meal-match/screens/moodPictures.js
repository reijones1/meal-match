// The painted backdrops, one tall picture per mood, in ../moods/<mood id>.jpg.
const pictures = import.meta.glob('../moods/*.jpg', { eager: true, query: '?url', import: 'default' })

export const moodIds = Object.keys(pictures).map((path) => path.match(/([^/]+)\.jpg$/)[1])
export const pictureFor = (id) => pictures[`../moods/${id}.jpg`] ?? null

export const hasMoodBackdrop = (id) => Boolean(pictureFor(id))

