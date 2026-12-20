import { useRef } from 'react'
import SwipeCard from '../../../core/components/SwipeCard'
import CardFace from './CardFace'
import DeckProgress from './DeckProgress'
import { BanIcon, CheckIcon, CloseIcon, HeartIcon } from './icons'

// Renders the current interactive card plus up to two peeking behind it, so the deck reads
// as a tangible stack rather than one card popping in after another. Yes/No live here (not
// inside SwipeCard) since they sit outside the stack itself — they trigger the same fling
// animation as a drag-release via the ref SwipeCard exposes.
// `reactions` (group rounds, cuisine cards): also offer "Craving" (a strong yes) and "Not tonight" (a veto).
function SwipeDeck({ deck, index, onSwipe, teaseText, topLeft = null, reactions = false, cravingAvailable = true }) {
  const cardRef = useRef(null)
  const current = deck[index]
  const behindOne = deck[index + 1]
  const behindTwo = deck[index + 2]

  return (
    <div className="card-wrap">
      <div className="swipe-top">
        {topLeft}
        <DeckProgress total={deck.length} index={index} />
      </div>

      <div className="card-stack">
        {behindTwo && (
          <div className="card card-peek" style={{ '--peek-depth': 2 }} aria-hidden="true">
            <CardFace cuisine={behindTwo} />
          </div>
        )}
        {behindOne && (
          <div className="card card-peek" style={{ '--peek-depth': 1 }} aria-hidden="true">
            <CardFace cuisine={behindOne} />
          </div>
        )}
        <SwipeCard key={current.id} ref={cardRef} cuisine={current} onSwipe={onSwipe} teaseText={teaseText} Face={CardFace} />
      </div>

      <div className="buttons">
        <button type="button" className="btn-no" onClick={() => cardRef.current?.swipe('left')} aria-label="Pass">
          <CloseIcon size={28} />
        </button>
        <button type="button" className="btn-yes" onClick={() => cardRef.current?.swipe('right')} aria-label="Yes">
          <CheckIcon size={28} />
        </button>
      </div>

      {reactions && (
        <div className="reaction-buttons">
          <button type="button" className="btn-reaction btn-craving" onClick={() => cardRef.current?.swipe('right', 'craving')} disabled={!cravingAvailable}>
            <HeartIcon size={18} /> {cravingAvailable ? 'Craving' : 'Craving used'}
          </button>
          <button type="button" className="btn-reaction btn-not-tonight" onClick={() => cardRef.current?.swipe('left', 'not_tonight')}>
            <BanIcon size={18} /> Not tonight
          </button>
        </div>
      )}
    </div>
  )
}

export default SwipeDeck
