import { useState } from 'react'
import { themeFor } from '../../delivery-riso/cuisineThemes'

// A cuisine's risograph image floating above a soft floor shadow. Until the image has loaded,
// or if the cuisine has no image yet, its first letter shows in its place.
function RisoImage({ cuisine, size = 'large' }) {
  const { image } = themeFor(cuisine)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const showImage = image && !failed

  return (
    <div className={`riso riso-${size}`} aria-hidden="true">
      <span className="riso-shadow" />
      {(!showImage || !loaded) && <span className="riso-letter">{(cuisine?.name ?? '?').charAt(0)}</span>}
      {showImage && (
        <img
          className={`riso-img${loaded ? ' riso-img-loaded' : ''}`}
          src={image}
          alt=""
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  )
}

export default RisoImage
