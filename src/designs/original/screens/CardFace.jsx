import { useState } from 'react'

// Shared between the interactive top card and the peeking cards behind it — a real food
// photo (warm-graded, cropped close per how this was asked for) with the name/tagline
// overlaid in a bottom scrim, or the plain emoji/description treatment when there's no photo
// (no location yet, this cuisine's lookup came back empty, or the image failed to load).
function CardFace({ cuisine }) {
  const [imageFailed, setImageFailed] = useState(false)
  const showPhoto = cuisine.photoUrl && !imageFailed

  if (showPhoto) {
    return (
      <>
        <img className="card-photo" src={cuisine.photoUrl} alt="" onError={() => setImageFailed(true)} />
        <div className="card-photo-scrim" aria-hidden="true" />
        <div className="card-photo-content">
          <h2 className="card-photo-title">{cuisine.name}</h2>
          <p className="card-tagline">{cuisine.tagline ?? cuisine.description}</p>
        </div>
      </>
    )
  }

  return (
    <div className="card-emoji-fallback">
      <div className="card-emoji">{cuisine.emoji}</div>
      <h2>{cuisine.name}</h2>
      <p>{cuisine.description}</p>
    </div>
  )
}

export default CardFace
