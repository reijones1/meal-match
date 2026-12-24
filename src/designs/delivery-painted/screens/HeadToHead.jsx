import { useEffect, useRef, useState } from 'react'
import RestaurantMap from '../../../core/components/RestaurantMap'
import RestaurantMapModal from '../../../core/components/RestaurantMapModal'
import { describeOpenStatus } from '../../../lib/openingHours'
import { formatPrice } from '../../../lib/priceLevel'
import { formatSummaryLine } from '../../../lib/tiebreak'
import CuisineRow from './CuisineRow'
import QuietPeople from './QuietPeople'
import ScreenHeading from './ScreenHeading'

// Loads the map only once its card is on screen: every map is a billed Google load, and with four
// cuisines tied most of them start off screen.
function LazyMap({ children }) {
  const ref = useRef(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (seen || !ref.current) return undefined
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true)
      return undefined
    }
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { rootMargin: '120px' })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [seen])
  return (
    <div ref={ref} className="h2h-map">
      {seen ? children : <div className="h2h-map-placeholder" aria-hidden="true" />}
    </div>
  )
}

function Place({ restaurant }) {
  const price = formatPrice(restaurant.priceLevel, restaurant.priceRange)
  const facts = [
    restaurant.rating != null && `Rated ${restaurant.rating}`,
    price !== 'Price not available' && price,
    restaurant.durationText,
  ].filter(Boolean)
  return (
    <li className="h2h-place">
      <span className="h2h-place-name">{restaurant.name}</span>
      {facts.length > 0 && <span className="h2h-place-facts">{facts.join(' · ')}</span>}
      {restaurant.openStatus && <span className="h2h-place-open">{describeOpenStatus(restaurant.openStatus)}</span>}
    </li>
  )
}

function CuisineCard({ item, preview, startsOpen, travelMode, myVote, voting, onVote, onExpand }) {
  // The restaurants can be folded away to make a long list of cuisines shorter. Folded, the map isn't loaded either.
  const [open, setOpen] = useState(startsOpen)
  const places = preview?.restaurants ?? []
  const voted = myVote === item.name
  const summary = preview?.status === 'ok' ? formatSummaryLine(preview.summary, travelMode) : ''

  return (
    <article className={`h2h-card${voted ? ' h2h-card-voted' : ''}`} aria-label={item.name}>
      <h2 className="h2h-card-title">
        <CuisineRow cuisine={item} />
      </h2>

      {!preview && <p className="h2h-summary">Finding restaurants…</p>}
      {preview?.status === 'error' && <p className="h2h-summary">Couldn't load restaurants for this one. You can still vote.</p>}
      {preview?.status === 'ok' && places.length === 0 && <p className="h2h-summary">No open places found nearby right now.</p>}
      {summary && places.length > 0 && <p className="h2h-summary">{summary}</p>}

      {places.length > 0 && (
        <button type="button" className="h2h-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? 'Hide restaurants' : `Show restaurants (${places.length})`}
        </button>
      )}

      {open && places.length > 0 && preview.search_center && (
        <LazyMap>
          <RestaurantMap variant="preview" userLocation={preview.search_center} restaurants={places} onExpandRequest={onExpand} />
        </LazyMap>
      )}

      {open && places.length > 0 && (
        <ol className="h2h-places">
          {places.map((r) => (
            <Place key={r.id} restaurant={r} />
          ))}
        </ol>
      )}

      <button
        type="button"
        className="btn btn-primary"
        onClick={() => onVote(item.name)}
        // A vote is only accepted once this cuisine's preview has been saved, so wait for it.
        disabled={Boolean(myVote) || voting || !preview}
        aria-pressed={voted}
      >
        {voted ? 'Your vote' : `Vote for ${item.name}`}
      </button>
    </article>
  )
}

// Shown after a draw: the tied cuisines side by side with real places, and one vote each. Only a
// count of who has voted is shown, never who or what for, so nobody is swayed. Logic: core/hooks/useGroupResult.
function HeadToHead({ items, voted, total, myVote, tiedCount, travelMode, error, voting, quiet, handleVote, handleRetryPreviews, isHost, onSkip }) {
  const [expanded, setExpanded] = useState(null) // cuisine name whose big map is open
  const [activeId, setActiveId] = useState(null)
  const open = items.find((entry) => entry.item.name === expanded)

  const countLine = myVote
    ? `You voted for ${myVote}. ${voted} of ${total} have voted.`
    : `${voted} of ${total} have voted. Pick where you'd rather go.`

  return (
    <div className="tie-break head-to-head">
      <p className="round-label">After round 1</p>
      <ScreenHeading>It's a draw.</ScreenHeading>
      <p className="subline" role="status">{countLine}</p>
      <QuietPeople {...quiet} />
      {tiedCount > items.length && (
        <p className="h2h-note">
          {tiedCount} cuisines tied. Showing {items.length}, picked at random.
        </p>
      )}

      <ul className="h2h-list">
        {items.map(({ item, preview }) => (
          <li key={item.id}>
            <CuisineCard
              item={item}
              preview={preview}
              // Three or four cuisines with everything open is a very long page to vote from.
              startsOpen={items.length <= 2}
              travelMode={travelMode}
              myVote={myVote}
              voting={voting}
              onVote={handleVote}
              onExpand={() => setExpanded(item.name)}
            />
          </li>
        ))}
      </ul>

      {error && <p className="form-error" role="alert">{error}</p>}
      {isHost && (
        <div className="bottom-bar">
          {error && (
            <button type="button" className="btn btn-primary" onClick={handleRetryPreviews}>
              Try again
            </button>
          )}
          <button type="button" className="btn-text" onClick={onSkip}>
            Skip and decide now
          </button>
        </div>
      )}
      {!isHost && <p className="restaurant-status">The host can skip the vote and pick instead.</p>}

      {open?.preview?.search_center && (
        <RestaurantMapModal
          userLocation={open.preview.search_center}
          restaurants={open.preview.restaurants}
          activeId={activeId}
          onSelect={setActiveId}
          travelMode={travelMode}
          groupMode
          onClose={() => setExpanded(null)}
        />
      )}
    </div>
  )
}

export default HeadToHead
