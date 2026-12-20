import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { playSwipeSound, vibrateShort } from '../../lib/feedback'

const SWIPE_THRESHOLD = 100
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
  // A ref, not the `exit` state, so a second tap or drag-release landing before React re-renders
  // can't start a second exit. Two exits would record two votes and skip the next card.
  const exitingRef = useRef(false)
  // Set when the exit came from the Craving / Not tonight buttons rather than a plain yes or no.
  const reactionRef = useRef(null)
  const reportedRef = useRef(false)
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
    setDragging(false)
    setSpringBack(false)
    // The effect above passes the card's own item, so the vote can't land on a different card.
    setExit({ direction, x: flingX, rotation: flingRotation })
  }

  useImperativeHandle(ref, () => ({ swipe: startExit }))

  function handlePointerDown(e) {
    if (exitingRef.current) return
    setDragging(true)
    setSpringBack(false)
    startX.current = e.clientX
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Some browsers/input devices can reject capture for a given pointer id — the drag
      // still works fine without it, so this is never worth failing the whole gesture over.
    }
  }

  function handlePointerMove(e) {
    if (!dragging) return
    setDragX(e.clientX - startX.current)
  }

  function finishDrag() {
    if (!dragging) return
    setDragging(false)
    if (dragX > SWIPE_THRESHOLD) {
      startExit('right')
    } else if (dragX < -SWIPE_THRESHOLD) {
      startExit('left')
    } else {
      setSpringBack(true)
      setDragX(0)
    }
  }

  // The browser can cancel a drag (a system gesture, a lost pointer). Without this the card would
  // be left mid-drag and stop responding properly, so it springs back instead.
  function cancelDrag() {
    if (!dragging) return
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
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerLeave={finishDrag}
      onPointerCancel={cancelDrag}
    >
      {teaseText && <div className="social-tease">{teaseText}</div>}

      <div
        className="badge badge-yes"
        style={{ opacity: yumOpacity, transform: `rotate(10deg) scale(${0.85 + 0.2 * yumOpacity})` }}
      >
        {rightBadgeText}
      </div>
      <div
        className="badge badge-no"
        style={{ opacity: nahOpacity, transform: `rotate(-10deg) scale(${0.85 + 0.2 * nahOpacity})` }}
      >
        {leftBadgeText}
      </div>

      <Face cuisine={cuisine} />
    </div>
  )
})

export default SwipeCard
