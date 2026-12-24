import { useState } from 'react'
import { describeRestaurant } from '../../../lib/restaurantFacts'
import DirectionsButton from './DirectionsButton'
import PlaceDescription from './PlaceDescription'
import { ShareIcon } from './icons'

function Photo({ url, className }) {
  const [failed, setFailed] = useState(false)
  const showing = url && !failed
  return (
    <div className={`${className}${showing ? '' : ` ${className}-missing`}`}>
      {showing && <img src={url} alt="" onError={() => setFailed(true)} />}
    </div>
  )
}

function Facts({ place, travelMode }) {
  const { travelAndPrice, ratingAndHours } = describeRestaurant(place, { travelMode, groupMode: true })
  return (
    <>
      <span className="restaurant-meta">{travelAndPrice}</span>
      {ratingAndHours && <span className="restaurant-rating">{ratingAndHours}</span>}
    </>
  )
}

// One card per place, and one vote each. The line under the headline (see ResultScreen) says how many have
// voted. Who has, and what for, isn't shown anywhere, so nobody is swayed.
function Choices({ vote, travelMode, sending, handleVote, descriptions }) {
  return (
    <ol className="restaurant-list">
      {vote.places.map((place, index) => {
        const mine = vote.myPlace?.id === place.id
        return (
          <li key={place.id} className="restaurant-item restaurant-item-featured">
            <span className="restaurant-index">{index + 1}</span>
            <Photo url={place.photoUrl} className="restaurant-photo" />
            <div className="restaurant-info">
              <h2 className="restaurant-name">{place.name}</h2>
              <Facts place={place} travelMode={travelMode} />
            </div>
            <PlaceDescription description={descriptions[place.id]} />
            <button
              type="button"
              className="btn btn-vote"
              onClick={() => handleVote(place.id)}
              disabled={Boolean(vote.myPlace) || sending}
              aria-pressed={mine}
            >
              {mine ? 'Your vote' : `Vote for ${place.name}`}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

// Where everyone is going: the same on every phone. The headline says its name.
function Answer({ place, travelMode, origin, sent, chatText, handleSend }) {
  return (
    <>
      <Photo url={place.photoUrl} className="place-photo" />
      <div className="restaurant-info">
        <Facts place={place} travelMode={travelMode} />
        <span className="restaurant-address">{place.address}</span>
      </div>
      <div>
        <DirectionsButton restaurant={place} origin={origin} travelMode={travelMode} />
        <button type="button" className="btn btn-invite" onClick={handleSend}>
          <ShareIcon /> Send to the chat
        </button>
        <p className="lobby-hint" role="status">
          {sent === 'copied' && 'Copied. Paste it into your group chat.'}
          {sent === 'failed' && (
            <>
              Copy this and send it: <span className="invite-link">{chatText}</span>
            </>
          )}
        </p>
      </div>
    </>
  )
}

// The group's vote on one restaurant, then the answer, where the list would be. Logic: core/hooks/usePlaceVote.
function PlaceVote({ vote, listLength, travelMode, origin, sending, error, sent, chatText, descriptions, handleVote, handleDecide, handleBrowse, handleSend }) {
  return (
    <div className="place-vote">
      {vote.chosen ? (
        <Answer place={vote.chosen} travelMode={travelMode} origin={origin} sent={sent} chatText={chatText} handleSend={handleSend} />
      ) : (
        <Choices vote={vote} travelMode={travelMode} sending={sending} handleVote={handleVote} descriptions={descriptions} />
      )}
      {error && !vote.chosen && <p className="form-error" role="alert">{error}</p>}
      <div className="text-actions">
        {vote.canDecide && (
          <button type="button" className="btn-text" onClick={handleDecide} disabled={sending}>
            Decide now
          </button>
        )}
        {listLength > 0 && (
          <button type="button" className="btn-text" onClick={handleBrowse}>
            See all {listLength} places
          </button>
        )}
      </div>
    </div>
  )
}

export default PlaceVote
