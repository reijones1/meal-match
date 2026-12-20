import { useLayoutEffect, useRef, useState } from 'react'
import RisoImage from './RisoImage'
import { hasMoodBackdrop, pictureFor } from './moodPictures'

// What moves when you swipe: the floating image and the cuisine's name, together. No card.
// A mood has no floating image: the full-screen painting behind it (MoodBackdrop) is its picture.
// The food in that painting is drawn again here, on the card, so it travels with the name when you
// swipe, and the background keeps a soft hole where it was (see "Mood backdrop" in styles.css).
function MoodFace({ cuisine }) {
  const carry = useRef(null)
  const [offset, setOffset] = useState({ x: 0, y: 0 })

  // The painting is placed against the screen, so the card needs to know where it sits on screen.
  // The stage (the card's untransformed parent) is measured, not the card, which is moving.
  useLayoutEffect(() => {
    const measure = () => {
      const stage = carry.current?.closest('.float-stage')
      if (!stage) return
      const { left, top } = stage.getBoundingClientRect()
      setOffset((o) => (o.x === left && o.y === top ? o : { x: left, y: top }))
    }
    measure()
    window.addEventListener('resize', measure)
    // Re-measure as a swipe starts, in case the page has shifted since (fonts loading, a banner).
    window.addEventListener('pointerdown', measure, true)
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('pointerdown', measure, true)
      observer.disconnect()
    }
  }, [])

  return (
    <>
      <div className="mood-carry" ref={carry} aria-hidden="true">
        <div
          className="mood-sharp mood-sharp-food"
          style={{ '--art': `url(${pictureFor(cuisine.id)})`, '--ox': `${offset.x}px`, '--oy': `${offset.y}px` }}
        />
      </div>
      <div className="float-text float-text-mood">
        <h2>{cuisine.name}</h2>
        <p>{cuisine.tagline ?? cuisine.description}</p>
      </div>
    </>
  )
}

function CardFace({ cuisine }) {
  if (hasMoodBackdrop(cuisine.id)) return <MoodFace cuisine={cuisine} />

  return (
    <>
      <RisoImage cuisine={cuisine} />
      <div className="float-text">
        <h2>{cuisine.name}</h2>
        <p>{cuisine.tagline ?? cuisine.description}</p>
      </div>
    </>
  )
}

export default CardFace
