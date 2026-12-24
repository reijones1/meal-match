import { useRef } from 'react'
import SwipeCard from '../../../core/components/SwipeCard'
import CardFace from './CardFace'
import DeckProgress from './DeckProgress'
import ScreenHeading from './ScreenHeading'
import { BanIcon, CheckIcon, CloseIcon, HeartIcon, UndoIcon } from './icons'
import { themeFor } from '../cuisineThemes'

// The current cuisine floating on its colour, with Pass / Yes please underneath. The drag and
// fling come from the shared SwipeCard; the buttons trigger the same fling through its ref.
// `onUndo` is null when there's no swipe to take back.
function SwipeDeck({ deck, index, onSwipe, onUndo = null, teaseText, topLeft = null, roundLabel = null, heading = 'Swipe on cuisines', footer = null, reactions = false, cravingAvailable = true }) {
  const cardRef = useRef(null)
  const passRef = useRef(null)
  const current = deck[index]
  const nextImage = deck[index + 1] ? themeFor(deck[index + 1]).image : null

  // Undo goes away once used, and would take a keyboard's place on the page with it.
  function handleUndoClick() {
    onUndo()
    passRef.current.focus({ preventScroll: true })
  }

  return (
    <div className="card-wrap">
      <ScreenHeading className="visually-hidden" aria-describedby="card-now">
        {heading}
      </ScreenHeading>
      {/* Says each new card to a screen reader, because after a vote the focus stays on the button. */}
      <p id="card-now" className="visually-hidden" role="status">
        {current.name}. {current.tagline ?? current.description}
      </p>
      <div className="swipe-top">
        {topLeft}
        <DeckProgress total={deck.length} index={index} />
      </div>
      <div className="progress-track" aria-hidden="true">
        <span style={{ width: `${(index / deck.length) * 100}%` }} />
      </div>
      {roundLabel && <p className="round-label">{roundLabel}</p>}

      <div className="float-stage">
        <SwipeCard
          key={current.id}
          ref={cardRef}
          className="float-card"
          cuisine={current}
          onSwipe={onSwipe}
          teaseText={teaseText}
          Face={CardFace}
          rightBadgeText="Yes please"
          leftBadgeText="Pass"
        />
      </div>
      {/* Fetch the next cuisine's image early so it's ready when its colour fades in. */}
      {nextImage && <img className="preload" src={nextImage} alt="" aria-hidden="true" />}

      <div className="buttons">
        {onUndo && (
          <button type="button" className="swipe-btn swipe-btn-undo" onClick={handleUndoClick} aria-label="Undo last swipe">
            <span className="swipe-circle">
              <UndoIcon />
            </span>
            <span className="swipe-label" aria-hidden="true">
              Undo
            </span>
          </button>
        )}
        <button ref={passRef} type="button" className="swipe-btn swipe-btn-no" onClick={() => cardRef.current?.swipe('left')} aria-label="Pass">
          <span className="swipe-circle">
            <CloseIcon size={28} />
          </span>
          <span className="swipe-label" aria-hidden="true">
            Pass
          </span>
        </button>
        <button type="button" className="swipe-btn swipe-btn-yes" onClick={() => cardRef.current?.swipe('right')} aria-label="Yes please">
          <span className="swipe-circle">
            <CheckIcon size={28} />
          </span>
          <span className="swipe-label" aria-hidden="true">
            Yes please
          </span>
        </button>
      </div>
      {reactions && (
        <div className="reaction-buttons">
          <button type="button" className="btn-reaction" onClick={() => cardRef.current?.swipe('right', 'craving')} disabled={!cravingAvailable}>
            <HeartIcon size={18} /> {cravingAvailable ? 'Craving' : 'Craving used'}
          </button>
          <button type="button" className="btn-reaction" onClick={() => cardRef.current?.swipe('left', 'not_tonight')}>
            <BanIcon size={18} /> Not tonight
          </button>
        </div>
      )}
      {footer}
    </div>
  )
}

export default SwipeDeck
