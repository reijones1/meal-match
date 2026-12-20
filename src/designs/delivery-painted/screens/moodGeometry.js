// Where the sharp mood painting sits on screen. The background (MoodBackdrop) and the food that
// travels with the swipe card (CardFace) must draw the painting in exactly the same place, so both
// read these numbers. They are set once on the page as CSS variables (--mo-left, --mo-top, --mo-w,
// --mo-h, in pixels) and follow the screen size.
import { useEffect } from 'react'

// All the mood paintings are the same shape.
const ART_RATIO = 768 / 1376
// The painting is fitted inside the screen, a little oversize (3% each side), and sits 28% of the
// way down the spare height. This is how the full-screen version always drew it.
const OVERSIZE = 0.03
const SPARE_DOWN = 0.28

export function artRect(width, height) {
  const boxW = width * (1 + 2 * OVERSIZE)
  const boxH = height * (1 + 2 * OVERSIZE)
  const w = Math.min(boxW, boxH * ART_RATIO)
  const h = w / ART_RATIO
  return {
    left: -OVERSIZE * width + (boxW - w) / 2,
    top: -OVERSIZE * height + (boxH - h) * SPARE_DOWN,
    w,
    h,
  }
}

export function useMoodGeometry(ref) {
  useEffect(() => {
    const root = document.documentElement
    const apply = () => {
      const el = ref.current
      if (!el) return
      const { width, height } = el.getBoundingClientRect()
      const r = artRect(width, height)
      root.style.setProperty('--mo-left', `${r.left}px`)
      root.style.setProperty('--mo-top', `${r.top}px`)
      root.style.setProperty('--mo-w', `${r.w}px`)
      root.style.setProperty('--mo-h', `${r.h}px`)
      // Where the food sits, in the coordinates of the slightly oversize soft layer (-3% each side),
      // so the soft copy can have a hole there too and no blurred ghost of the food is left behind.
      root.style.setProperty('--mo-hx', `${r.left + r.w / 2 + OVERSIZE * width}px`)
      root.style.setProperty('--mo-hy', `${r.top + r.h * 0.52 + OVERSIZE * height}px`)
      root.style.setProperty('--mo-hrx', `${r.w * 0.62}px`)
      root.style.setProperty('--mo-hry', `${r.h * 0.36}px`)
    }
    apply()
    window.addEventListener('resize', apply)
    return () => window.removeEventListener('resize', apply)
  }, [ref])
}
