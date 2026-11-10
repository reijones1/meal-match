import { useState } from 'react'

// Shared between the interactive top card and the cards waiting behind it.
function CardFace({ cuisine }) {
  const [imageFailed, setImageFailed] = useState(false)
  const showPhoto = cuisine.photoUrl && !imageFailed

  // Photo area flush to the card edges. Cuisine cards have no photos yet, so the placeholder
  // colour shows with the cuisine's emoji as its picture; a photo, when there is one, covers it.
  return (
    <>
      <div className="card-photo-area">
        {showPhoto ? (
          <img className="card-photo" src={cuisine.photoUrl} alt="" onError={() => setImageFailed(true)} />
        ) : (
          <span className="card-emoji" aria-hidden="true">
            {cuisine.emoji}
          </span>
        )}
      </div>
      <div className="card-text">
        <h2>{cuisine.name}</h2>
        <p>{cuisine.tagline ?? cuisine.description}</p>
      </div>
    </>
  )
}

export default CardFace
