import { useEffect, useRef } from 'react'

// Small copies (224px) of the paintings in ../cuisines, on white, so the strip doesn't slow the first
// page down. Made by scripts/whiten-home-strip.mjs.
const paintings = import.meta.glob('../home-strip/*.jpg', { eager: true, query: '?url', import: 'default' })
const DISHES = ['Thai', 'Mexican', 'Italian', 'Ramen', 'Lebanese', 'Indian', 'Korean', 'British', 'Greek', 'Ethiopian'].map(
  (name) => ({ name, image: paintings[`../home-strip/${name.toLowerCase()}.jpg`] }),
)

const LAP_MS = 60_000 // how long the drift takes to go once through every dish
const GLIDE_MS = 325 // how quickly a flick slows down
const SLOWEST = 0.02 // pixels a millisecond: about the drift's own speed, so one runs into the other

// Dishes drifting past, which can be swiped, dragged with a mouse or scrolled sideways. The drift is a
// looping animation, and swiping moves its clock, so there's no end to reach in either direction.
function useSwipeableDrift() {
  const stripRef = useRef(null)

  useEffect(() => {
    const strip = stripRef.current
    const track = strip.firstElementChild
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const drift = track.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-50%)' }], {
      duration: LAP_MS,
      iterations: Infinity,
    })
    let drag = null // { x, at, speed } while a finger or the mouse button is down
    let hovering = false
    let frame = 0

    const carryOn = () => (still || hovering || drag ? drift.pause() : drift.play())
    const moveBy = (pixels) => {
      const time = Number(drift.currentTime ?? 0) - (pixels / (track.offsetWidth / 2)) * LAP_MS
      drift.currentTime = ((time % LAP_MS) + LAP_MS) % LAP_MS
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      drift.pause()
    }
    const glide = (speed) => {
      let last = performance.now()
      const step = (now) => {
        const ms = Math.max(0, now - last)
        last = now
        speed *= Math.exp(-ms / GLIDE_MS)
        if (Math.abs(speed) < SLOWEST) return carryOn()
        moveBy(speed * ms)
        frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }

    const onDown = (event) => {
      if (event.button !== 0 || !event.isPrimary) return
      stop()
      drag = { x: event.clientX, at: event.timeStamp, speed: 0 }
      strip.setPointerCapture(event.pointerId)
    }
    const onMove = (event) => {
      if (!drag || !event.isPrimary) return
      const pixels = event.clientX - drag.x
      const ms = Math.max(1, event.timeStamp - drag.at)
      moveBy(pixels)
      // Smoothed, because the last movement before letting go is often a tiny one.
      drag = { x: event.clientX, at: event.timeStamp, speed: drag.speed * 0.4 + (pixels / ms) * 0.6 }
    }
    // Also when the browser takes the touch over to scroll the page up or down.
    const onUp = (event) => {
      if (!drag || !event.isPrimary) return
      const { speed, at } = drag
      drag = null
      const flicked = event.type === 'pointerup' && event.timeStamp - at < 80 && !still
      if (flicked) glide(speed)
      else carryOn()
    }
    const onEnter = (event) => {
      if (event.pointerType !== 'mouse') return
      hovering = true
      if (!drag) stop()
    }
    const onLeave = () => {
      if (!hovering) return
      hovering = false
      if (!drag) {
        stop()
        carryOn()
      }
    }
    const onWheel = (event) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault() // or the browser goes back a page
      moveBy(-event.deltaX)
    }

    carryOn()
    strip.addEventListener('pointerdown', onDown)
    strip.addEventListener('pointermove', onMove)
    strip.addEventListener('pointerup', onUp)
    strip.addEventListener('pointercancel', onUp)
    strip.addEventListener('pointerenter', onEnter)
    strip.addEventListener('pointerleave', onLeave)
    strip.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      cancelAnimationFrame(frame)
      drift.cancel()
      strip.removeEventListener('pointerdown', onDown)
      strip.removeEventListener('pointermove', onMove)
      strip.removeEventListener('pointerup', onUp)
      strip.removeEventListener('pointercancel', onUp)
      strip.removeEventListener('pointerenter', onEnter)
      strip.removeEventListener('pointerleave', onLeave)
      strip.removeEventListener('wheel', onWheel)
    }
  }, [])

  return stripRef
}

// Decoration, so screen readers skip it. The list is there twice so the drift can loop without a jump.
function DishStrip() {
  const stripRef = useSwipeableDrift()
  return (
    <div className="home-strip" aria-hidden="true" ref={stripRef}>
      <div className="home-strip-track">
        {[...DISHES, ...DISHES].map(({ name, image }, i) => (
          <figure key={i} className="home-dish">
            <img src={image} alt="" width="224" height="224" loading="lazy" decoding="async" draggable={false} />
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}

export default DishStrip
