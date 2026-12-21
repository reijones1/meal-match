import { useLayoutEffect, useRef, useState } from 'react'
import RisoImage from './RisoImage'
import { foodFor, hasMoodBackdrop } from './moodPictures'
import { EFFECTS, Effect } from './MoodBackdrop'

// What moves when you swipe: the floating image and the cuisine's name, together. No card.
// A mood has no floating image: the full-screen painting behind it (MoodBackdrop) is its picture.
// The painting behind has the food painted out; the food itself is a separate picture drawn here,
// on the card, so it travels with the name when you swipe (see "Mood backdrop" in styles.css).
function MoodFace({ cuisine }) {
  const carry = useRef(null)
  const food = foodFor(cuisine.id)
  const effect = EFFECTS[cuisine.id]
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
        {effect && (
          // The steam, smoke or embers are part of the card too, so they travel with the food. This box
          // is as big as the screen and lined up with it, which is where the effect was designed to sit.
          <div className="mood-fx-box" style={{ '--ox': `${offset.x}px`, '--oy': `${offset.y}px` }}>
            <Effect kind={effect.kind} count={effect.count} />
          </div>
        )}
        {food && (
          <img
            className="mood-food"
            src={food.url}
            alt=""
            draggable={false}
            style={{
              '--fx': food.box.x,
              '--fy': food.box.y,
              '--fw': food.box.w,
              '--fh': food.box.h,
              '--ox': `${offset.x}px`,
              '--oy': `${offset.y}px`,
            }}
          />
        )}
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
