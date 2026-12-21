// Full-screen painted backdrop for the mood cards (step 1 of a group round). One layer per mood is
// kept mounted and the current one fades in, so swiping from one mood to the next crossfades.
// The pictures live in ../moods/<mood id>-bg.webp (tall, phone-shaped paintings with the food painted out; the name is the
// mood id from src/data/moods.js). A mood with no picture simply gets no backdrop.
//
// On top of each painting sits a small animated effect that suits the food: steam or smoke rising,
// embers, sparkles, drifting spice. They are plain CSS (see "Mood backdrop" in styles.css), sit
// behind the card, and are switched off for people who ask their device for reduced motion.

import { useRef } from 'react'
import { moodIds, pictureFor } from './moodPictures'
import { useMoodGeometry } from './moodGeometry'

function MoodBackdrop({ moodId }) {
  const ref = useRef(null)
  useMoodGeometry(ref)
  return (
    <div className="mood-backdrop" aria-hidden="true" ref={ref}>
      {moodIds.map((id) => {
        return (
          <div key={id} className={`mood-layer${id === moodId ? ' is-active' : ''}`}>
            <div className="mood-art" style={{ '--art': `url(${pictureFor(id)})` }} />
          </div>
        )
      })}
      <div className="mood-scrim" />
    </div>
  )
}

export default MoodBackdrop
