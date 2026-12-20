import RisoImage from './RisoImage'
import { hasMoodBackdrop } from './moodPictures'

// What moves when you swipe: the floating image and the cuisine's name, together. No card.
// A mood has no floating image: the full-screen painting behind it (MoodBackdrop) is its picture,
// so only the name moves, on a soft strip that keeps it readable.
function CardFace({ cuisine }) {
  if (hasMoodBackdrop(cuisine.id)) {
    return (
      <div className="float-text float-text-mood">
        <h2>{cuisine.name}</h2>
        <p>{cuisine.tagline ?? cuisine.description}</p>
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
