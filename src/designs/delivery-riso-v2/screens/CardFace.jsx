import RisoImage from './RisoImage'

// What moves when you swipe: the floating image and the cuisine's name, together. No card.
function CardFace({ cuisine }) {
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
