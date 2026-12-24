import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { playSwipeSound, vibrateShort } from '../../lib/feedback'

const SWIPE_THRESHOLD = 70
// A quick flick counts as a swipe even if it is short: pixels per millisecond, and the least distance.
const FLICK_SPEED = 0.4
const FLICK_MIN_DISTANCE = 24
const EXIT_DURATION_MS = 230
const MAX_ROTATION_DEG = 18

// The interactive top card, shared by every design: drag physics, haptics, the drag feedback
// labels and the fling-off/spring-back exit. A design supplies `Face` (what's printed on the
// card), the label wording and `className`; it never re-implements the physics.
//
// The interactive top card: drag physics, the YUM/NAH stamps, and the fling-off/spring-back
// exit animation. Exposes `swipe(direction, reaction)` via ref so the Yes/No buttons (rendered by the
// parent SwipeDeck, since they sit outside the card stack) can trigger the exact same exit
// sequence a drag-release does, instead of a separate instant/no-animation path.
const SwipeCard = forwardRef(function SwipeCard(
  { cuisine, onSwipe, teaseText, Face, className = 'card', rightBadgeText = 'Yes', leftBadgeText = 'Pass' },
  ref,
) {
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [springBack, setSpringBack] = useState(false)
  const [exit, setExit] = useState(null) // { direction, x, rotation } | null
  const startX = useRef(0)
  // The live drag distance and speed. The release reads these, not the `dragX` state, which can be a
  // frame behind on a fast flick and made the card spring back instead of leaving.
  const dragXRef = useRef(0)
  const lastMove = useRef({ x: 0, t: 0, speed: 0 })
  // A ref, not the `exit` state, so a second tap or drag-release landing before React re-renders
  // can't start a second exit. Two exits would record two votes and skip the next card.
  const exitingRef = useRef(false)
  // Set when the exit came from the Craving / Not tonight buttons rather than a plain yes or no.
  const reactionRef = useRef(null)
  const reportedRef = useRef(false)
  const draggingRef = useRef(false)
  const onSwipeRef = useRef(onSwipe)
  onSwipeRef.current = onSwipe

  // The vote is sent from an effect tied to `exit`, not a one-off timer. If React tears effects
  // down and runs them again while this card is still on screen (a hot reload during testing
  // does this), the timer is set up again, so the card can't be left flung off with no next card.
  useEffect(() => {
    if (!exit) return undefined
    const timer = setTimeout(() => {
      if (reportedRef.current) return
      reportedRef.current = true
      onSwipeRef.current(exit.direction, cuisine, reactionRef.current)
    }, EXIT_DURATION_MS)
    return () => clearTimeout(timer)
  }, [exit, cuisine])

  function startExit(direction, reaction = null) {
    if (exitingRef.current) return
    exitingRef.current = true
    reactionRef.current = reaction
    playSwipeSound()
    vibrateShort()
    const flingX = direction === 'right' ? window.innerWidth + 200 : -(window.innerWidth + 200)
    const flingRotation = direction === 'right' ? 32 : -32
    draggingRef.current = false
    setDragging(false)
    setSpringBack(false)
    // The effect above passes the card's own item, so the vote can't land on a different card.
    setExit({ direction, x: flingX, rotation: flingRotation })
  }

  useImperativeHandle(ref, () => ({ swipe: startExit }))

  // While a finger or mouse is down, the move and release are listened for on the whole window, not
  // only on the card. If the pointer slides off the card, or the phone drops the release (an edge
  // gesture, a notification), the card still finishes the drag instead of being left stuck half way.
  const stopListening = useRef(null)

  function handlePointerDown(e) {
    if (exitingRef.current || draggingRef.current) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    draggingRef.current = true
    setDragging(true)
    setSpringBack(false)
    startX.current = e.clientX
    dragXRef.current = 0
    lastMove.current = { x: e.clientX, t: performance.now(), speed: 0 }
    const pointerId = e.pointerId
    try {
      e.currentTarget.setPointerCapture(pointerId)
    } catch {
      // Some browsers/input devices can reject capture for a given pointer id; the window
      // listeners below still follow the drag, so this is never worth failing the gesture over.
    }
    const onMove = (ev) => {
      if (ev.pointerId === pointerId) handlePointerMove(ev)
    }
    const onUp = (ev) => {
      if (ev.pointerId !== pointerId) return
      stopListening.current?.()
      if (ev.type === 'pointercancel') cancelDrag()
      else finishDrag()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    stopListening.current = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      stopListening.current = null
    }
  }

  useEffect(() => () => stopListening.current?.(), [])

  // While a swipe card is on screen the page must not be able to grow sideways. A card dragged or flung
  // off the edge otherwise makes the page wider, and on a phone that zooms the screen out and drops the
  // drag, leaving the card stuck half way. (Every design shares this, so it is done here.)
  useEffect(() => {
    const els = [document.documentElement, document.body]
    const before = els.map((el) => el.style.overflowX)
    els.forEach((el) => {
      el.style.overflowX = 'clip'
    })
    return () => els.forEach((el, i) => {
      el.style.overflowX = before[i]
    })
  }, [])

  function handlePointerMove(e) {
    if (!draggingRef.current) return
    const now = performance.now()
    const last = lastMove.current
    const dt = Math.max(now - last.t, 1)
    // Smooth the speed a little so one jittery event doesn't decide the swipe.
    lastMove.current = { x: e.clientX, t: now, speed: 0.6 * ((e.clientX - last.x) / dt) + 0.4 * last.speed }
    dragXRef.current = e.clientX - startX.current
    setDragX(dragXRef.current)
  }

  function finishDrag() {
    if (!draggingRef.current) return
    draggingRef.current = false
    stopListening.current?.()
    setDragging(false)
    const dx = dragXRef.current
    // A finger that paused before letting go is not a flick.
    const speed = performance.now() - lastMove.current.t > 100 ? 0 : lastMove.current.speed
    if (dx > SWIPE_THRESHOLD || (dx > FLICK_MIN_DISTANCE && speed > FLICK_SPEED)) {
      startExit('right')
    } else if (dx < -SWIPE_THRESHOLD || (dx < -FLICK_MIN_DISTANCE && speed < -FLICK_SPEED)) {
      startExit('left')
    } else {
      setSpringBack(true)
      setDragX(0)
    }
  }

  // The browser can cancel a drag (a system gesture, a lost pointer). Without this the card would
  // be left mid-drag and stop responding properly, so it springs back instead.
  function cancelDrag() {
    if (!draggingRef.current) return
    draggingRef.current = false
    setDragging(false)
    setSpringBack(true)
    setDragX(0)
  }

  const rotation = exit ? exit.rotation : Math.max(-MAX_ROTATION_DEG, Math.min(MAX_ROTATION_DEG, dragX / 12))
  const x = exit ? exit.x : dragX
  const cardStyle = {
    transform: `translateX(${x}px) rotate(${rotation}deg)`,
    transition: exit
      ? `transform ${EXIT_DURATION_MS}ms cubic-bezier(0.4, 0, 0.7, 1)`
      : dragging
        ? 'none'
        : springBack
          ? 'transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)'
          : 'transform 0.2s ease',
  }

  const dragProgress = Math.min(Math.abs(dragX) / SWIPE_THRESHOLD, 1)
  const yumOpacity = dragX > 0 ? dragProgress : 0
  const nahOpacity = dragX < 0 ? dragProgress : 0

  return (
    <div
      className={className}
      style={cardStyle}
      onPointerDown={handlePointerDown}
      onLostPointerCapture={finishDrag}
    >
      {teaseText && <div className="social-tease">{teaseText}</div>}

      <div
        className="badge badge-yes"
        aria-hidden="true"
        style={{ opacity: yumOpacity, transform: `rotate(10deg) scale(${0.85 + 0.2 * yumOpacity})` }}
      >
        {rightBadgeText}
      </div>
      <div
        className="badge badge-no"
        aria-hidden="true"
        style={{ opacity: nahOpacity, transform: `rotate(-10deg) scale(${0.85 + 0.2 * nahOpacity})` }}
      >
        {leftBadgeText}
      </div>

      <Face cuisine={cuisine} />
    </div>
  )
})

export default SwipeCard
