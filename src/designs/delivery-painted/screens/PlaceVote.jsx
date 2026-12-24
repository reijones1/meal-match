import { useState } from 'react'
import { describeRestaurant } from '../../../lib/restaurantFacts'
import DirectionsButton from './DirectionsButton'
import PlaceDescription from './PlaceDescription'
import { ShareIcon } from './icons'

export function Photo({ url, className }) {
  const [failed, setFailed] = useState(false)
  const showing = url && !failed
  return (
    <div className={`${className}${showing ? '' : ` ${className}-missing`}`}>
      {showing && <img src={url} alt="" onError={() => setFailed(true)} />}
    </div>
  )
}

export function Facts({ place, travelMode, origin }) {
  const { travelAndPrice, ratingAndHours } = describeRestaurant(place, { travelMode, groupMode: true, origin })
  return (
    <>
      <span className="restaurant-meta">{travelAndPrice}</span>
      {ratingAndHours && <span className="restaurant-rating">{ratingAndHours}</span>}
    </>
  )
}

// One card per place, and one vote each. The line under the headline (see ResultScreen) says how many have
// voted. Who has, and what for, isn't shown anywhere, so nobody is swayed.
function Choices({ vote, travelMode, origin, sending, handleVote, descriptions }) {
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
              <Facts place={place} travelMode={travelMode} origin={origin} />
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

const ORDERS = [
  { id: 'best', label: 'Best' },
  { id: 'cheapest', label: 'Cheapest' },
]

// Which three places the group is voting on. It's the same on every phone, so only the host can change it, and
// everyone else is told which it is and who to ask.
function OrderSwitch({ isHost, order, ordering, orderError, handleSelectOrder }) {
  if (!isHost) {
    return (
      <p className="radius-label">
        {order === 'cheapest' ? 'The cheapest nearby. The host can switch to the best.' : 'The best nearby. The host can switch to the cheapest.'}
      </p>
    )
  }
  return (
    <div>
      <div className="pill-tabs" role="group" aria-label="Which places to vote on">
        {ORDERS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={`pill-tab${order === id ? ' pill-tab-active' : ''}`}
            aria-pressed={order === id}
            onClick={() => handleSelectOrder(id)}
            disabled={ordering && order !== id}
          >
            {label}
          </button>
        ))}
      </div>
      {orderError && <p className="form-error" role="alert">{orderError}</p>}
    </div>
  )
}

// Where everyone is going: the same on every phone. The headline says its name. `solo`: where one person is
// going, on their own (see RestaurantResults).
export function Answer({ place, travelMode, origin, sent, chatText, handleSend, solo = false }) {
  return (
    <>
      <Photo url={place.photoUrl} className="place-photo" />
      <div className="restaurant-info">
        {/* On your own, `origin` can be a search area picked on the map, which isn't "from you". */}
        <Facts place={place} travelMode={travelMode} origin={solo ? null : origin} />
        <span className="restaurant-address">{place.address}</span>
      </div>
      <div>
        <DirectionsButton restaurant={place} origin={origin} travelMode={travelMode} />
        <button type="button" className="btn btn-invite" onClick={handleSend}>
          <ShareIcon /> {solo ? 'Send to a friend' : 'Send to the chat'}
        </button>
        <p className="lobby-hint" role="status">
          {sent === 'copied' && (solo ? 'Copied. Paste it into a message.' : 'Copied. Paste it into your group chat.')}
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
function PlaceVote({ isHost, order, canOrder, ordering, orderError, handleSelectOrder, vote, listLength, travelMode, origin, sending, error, sent, chatText, descriptions, handleVote, handleDecide, handleBrowse, handleSend }) {
  return (
    <div className="place-vote">
      {!vote.chosen && canOrder && (
        <OrderSwitch isHost={isHost} order={order} ordering={ordering} orderError={orderError} handleSelectOrder={handleSelectOrder} />
      )}
      {vote.chosen ? (
        <Answer place={vote.chosen} travelMode={travelMode} origin={origin} sent={sent} chatText={chatText} handleSend={handleSend} />
      ) : (
        <Choices vote={vote} travelMode={travelMode} origin={origin} sending={sending} handleVote={handleVote} descriptions={descriptions} />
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
