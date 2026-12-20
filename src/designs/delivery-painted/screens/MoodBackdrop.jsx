// Full-screen painted backdrop for the mood cards (step 1 of a group round). One layer per mood is
// kept mounted and the current one fades in, so swiping from one mood to the next crossfades.
// The pictures live in ../moods/<mood id>.jpg (tall, phone-shaped paintings; the file name is the
// mood id from src/data/moods.js). A mood with no picture simply gets no backdrop.
//
// On top of each painting sits a small animated effect that suits the food: steam or smoke rising,
// embers, sparkles, drifting spice. They are plain CSS (see "Mood backdrop" in styles.css), sit
// behind the card, and are switched off for people who ask their device for reduced motion.

import { useRef } from 'react'
import { moodIds, pictureFor } from './moodPictures'
import { useMoodGeometry } from './moodGeometry'

// Which effect each mood gets, and how many pieces it is made of.
export const EFFECTS = {
  'noodles-rice': { kind: 'steam', count: 6 },
  'warm-comforting': { kind: 'steam', count: 6 },
  'grill-smoke': { kind: 'smoke', count: 7 },
  'spicy-bold': { kind: 'embers', count: 14 },
  'light-fresh': { kind: 'sparkle', count: 12 },
  'something-different': { kind: 'dust', count: 16 },
}

// Fixed, repeatable "random" numbers between 0 and 1, so the pieces sit in the same places on every
// render (Math.random in render would move them every time the screen updates).
const unit = (i, salt) => {
  const v = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return v - Math.floor(v)
}

export function Effect({ kind, count }) {
  return (
    <div className={`mood-fx mood-fx-${kind}`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          style={{
            '--x': `${(unit(i, 1) * 100).toFixed(1)}`,
            '--delay': `${(-unit(i, 2) * 12).toFixed(2)}s`,
            '--dur': `${(0.7 + unit(i, 3) * 0.6).toFixed(2)}`,
            '--size': (0.6 + unit(i, 4) * 0.8).toFixed(2),
            '--drift': `${((unit(i, 5) - 0.5) * 60).toFixed(0)}px`,
            '--y': `${(unit(i, 6) * 100).toFixed(1)}`,
          }}
        />
      ))}
    </div>
  )
}

function MoodBackdrop({ moodId }) {
  const ref = useRef(null)
  useMoodGeometry(ref)
  return (
    <div className="mood-backdrop" aria-hidden="true" ref={ref}>
      {moodIds.map((id) => {
        const effect = EFFECTS[id]
        return (
          <div key={id} className={`mood-layer${id === moodId ? ' is-active' : ''}`}>
            <div className="mood-art" style={{ '--art': `url(${pictureFor(id)})` }} />
            {/* The sharp painting, with a soft hole where the food is: the food itself rides on the
                swipe card (CardFace), so it moves with the name when you swipe. */}
            <div className="mood-sharp" style={{ '--art': `url(${pictureFor(id)})` }} />
            {effect && <Effect kind={effect.kind} count={effect.count} />}
          </div>
        )
      })}
      <div className="mood-scrim" />
    </div>
  )
}

export default MoodBackdrop
