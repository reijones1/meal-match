import italianImage from './cuisines/italian-riso.png'
import japaneseImage from './cuisines/japanese-riso.png'
import koreanImage from './cuisines/korean-riso.png'
import thaiImage from './cuisines/thai-riso.png'

// Colours (and risograph image, where there is one) for each cuisine on the Swipe screen and
// the winning cuisine on the Result screen. Keyed by the cuisine's name in lowercase, which is
// also the image's file name: ./cuisines/<id>-riso.png.
//
// To add a cuisine: add an entry here. `tone` is 'dark' for dark backgrounds (light text) or
// 'light' for light backgrounds; it picks the chip, progress-track and shadow tints below.
// `image` is optional; without it the cuisine shows its first letter instead.
export const CUISINE_THEMES = {
  japanese: { bg: '#A3561A', text: '#FFF8EE', muted: '#FFF1E2', tone: 'dark', image: japaneseImage },
  thai: { bg: '#3E6B3A', text: '#FFF8EE', muted: '#E8F0E2', tone: 'dark', image: thaiImage },
  korean: { bg: '#8E2A20', text: '#FFF8EE', muted: '#F6DCD6', tone: 'dark', image: koreanImage },
  italian: { bg: '#EFE2C8', text: '#2B1A12', muted: '#5C4636', tone: 'light', image: italianImage },
}

// Any cuisine without its own colours yet uses these (Italian's), with the letter fallback.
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
