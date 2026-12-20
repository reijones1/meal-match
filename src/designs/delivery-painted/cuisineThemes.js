// Colours and painted image for each cuisine on the Swipe and Result screens (design 5).
// Keyed by the cuisine's name in lowercase. The image is the Cézanne-style painting in
// ./cuisines/<name, with dashes>.jpg; the whole screen is the painting's own background grey (sampled
// from its corners), so the picture has no visible square edge, with dark text on top.
//
// To add a cuisine: drop its painting in ./cuisines/ and add a line here.
const paintings = import.meta.glob('./cuisines/*.jpg', { eager: true, query: '?url', import: 'default' })
const t = (bg, slug) => ({ bg, text: '#2B1A12', muted: '#5C4636', tone: 'light', image: paintings[`./cuisines/${slug}.jpg`] ?? null })

export const CUISINE_THEMES = {
  'american': t('#D4D4D3', 'american'),
  'argentinian': t('#D0D0D0', 'argentinian'),
  'brazilian': t('#D1D1D1', 'brazilian'),
  'british': t('#D2D2D2', 'british'),
  'burmese': t('#D4D5D4', 'burmese'),
  'caribbean': t('#D4D4D4', 'caribbean'),
  'chinese': t('#D2D2D2', 'chinese'),
  'ethiopian': t('#D5D5D5', 'ethiopian'),
  'filipino': t('#D1D1D1', 'filipino'),
  'french': t('#D0D0D0', 'french'),
  'georgian': t('#D5D5D5', 'georgian'),
  'greek': t('#D1D1D1', 'greek'),
  'indian': t('#D3D4D3', 'indian'),
  'indonesian': t('#CFCFCF', 'indonesian'),
  'italian': t('#D1D1D1', 'italian'),
  'japanese': t('#D0D1D0', 'japanese'),
  'korean': t('#D2D2D2', 'korean'),
  'lebanese': t('#D4D4D4', 'lebanese'),
  'malaysian': t('#D4D4D4', 'malaysian'),
  'mexican': t('#D6D6D6', 'mexican'),
  'moroccan': t('#CFCFCF', 'moroccan'),
  'nepalese': t('#D2D2D2', 'nepalese'),
  'nigerian': t('#D6D6D6', 'nigerian'),
  'pakistani': t('#D0D0D0', 'pakistani'),
  'persian': t('#D1D1D1', 'persian'),
  'peruvian': t('#D4D4D4', 'peruvian'),
  'poke': t('#D2D3D3', 'poke'),
  'portuguese': t('#D1D1D1', 'portuguese'),
  'ramen': t('#D6D6D6', 'ramen'),
  'seafood': t('#CFCFCF', 'seafood'),
  'sichuan': t('#D0D1D1', 'sichuan'),
  'spanish': t('#D5D5D5', 'spanish'),
  'sri lankan': t('#D4D5D4', 'sri-lankan'),
  'taiwanese': t('#D2D2D2', 'taiwanese'),
  'thai': t('#D1D1D1', 'thai'),
  'turkish': t('#D2D2D2', 'turkish'),
  'vietnamese': t('#D3D3D2', 'vietnamese'),
}

// Any cuisine without its own colours yet uses these, with the letter fallback.
const FALLBACK_ID = 'italian'

const TINTS = {
  dark: { chip: 'rgba(255, 248, 238, 0.14)', track: 'rgba(255, 248, 238, 0.25)', shadow: 'rgba(0, 0, 0, 0.38)' },
  light: { chip: 'rgba(43, 26, 18, 0.08)', track: 'rgba(43, 26, 18, 0.15)', shadow: 'rgba(43, 26, 18, 0.30)' },
}

export function cuisineId(cuisine) {
  return (cuisine?.name ?? '').trim().toLowerCase()
}

// The colours and image for a cuisine (or the fallback set, without an image).
export function themeFor(cuisine) {
  const own = CUISINE_THEMES[cuisineId(cuisine)]
  const theme = own ?? CUISINE_THEMES[FALLBACK_ID]
  return { ...theme, ...TINTS[theme.tone], image: own?.image ?? null }
}

// The same, as CSS custom properties to put on an element's style.
export function cuisineStyle(cuisine) {
  const t = themeFor(cuisine)
  return {
    '--c-bg': t.bg,
    '--c-text': t.text,
    '--c-muted': t.muted,
    '--c-chip': t.chip,
    '--c-track': t.track,
    '--c-shadow': t.shadow,
  }
}
