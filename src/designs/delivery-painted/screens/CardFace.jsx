import RisoImage from './RisoImage'
import { hasMoodBackdrop, pictureFor } from './moodPictures'
import { Effect, EFFECTS } from './MoodBackdrop'

// What moves when you swipe: the floating image and the cuisine's name, together. No card.
// A mood's picture is its painting. It is part of the card, so the painting, its steam or embers and
// the name all move together when you swipe; a blurred copy fills the screen behind (MoodBackdrop).
function CardFace({ cuisine }) {
  if (hasMoodBackdrop(cuisine.id)) {
    const effect = EFFECTS[cuisine.id]
    return (
      <div className="mood-card">
        <div className="mood-card-art" style={{ '--art': `url(${pictureFor(cuisine.id)})` }}>
          {effect && <Effect kind={effect.kind} count={effect.count} />}
        </div>
        <div className="float-text float-text-mood">
          <h2>{cuisine.name}</h2>
          <p>{cuisine.tagline ?? cuisine.description}</p>
        </div>
      </div>
    )
  }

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
