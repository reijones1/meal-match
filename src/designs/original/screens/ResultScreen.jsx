import { SoloRestaurantsContainer } from '../../../core/containers'
import TieBreakScreen from './TieBreakScreen'
import Confetti from './Confetti'

function ResultScreen({
  onRestart,
  secondaryAction,
  renderResults,
  phase,
  liked,
  winner,
  others,
  displayedCuisine,
  setActiveCuisine,
  celebrating,
  setSelectedWinner,
  pickRandom,
}) {
  if (phase === 'none-liked') {
    return (
      <div className="results">
        <h2>You swiped no on everything. Try again?</h2>
        <button type="button" className="btn btn-restart" onClick={onRestart}>
          Restart
        </button>
        {secondaryAction && (
          <button type="button" className="btn btn-primary" onClick={secondaryAction.onClick}>
            {secondaryAction.label}
          </button>
        )}
      </div>
    )
  }

  if (phase === 'tiebreak') {
    return (
      <div className="results">
        <TieBreakScreen cuisines={liked} onPick={setSelectedWinner} onPickRandom={pickRandom} />
        <button type="button" className="btn btn-restart" onClick={onRestart}>
          Restart
        </button>
      </div>
    )
  }


  return (
    <div className="results">
      <p className="results-label">Tonight's winner:</p>
      <div className="winner-celebrate">
        {celebrating && <Confetti />}
        <div className="winner-emoji">{winner.emoji}</div>
      </div>
      <h1>{winner.name}</h1>

      {others.length > 0 && (
        <div className="also-liked">
          <p>Also in the running — tap one to see its restaurants instead:</p>
          <div className="cuisine-chip-row">
            <button
              type="button"
              className={`pill-tab${displayedCuisine.id === winner.id ? ' pill-tab-active' : ''}`}
              onClick={() => setActiveCuisine(winner)}
            >
              {winner.emoji} {winner.name}
            </button>
            {others.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`pill-tab${displayedCuisine.id === c.id ? ' pill-tab-active' : ''}`}
                onClick={() => setActiveCuisine(c)}
              >
                {c.emoji} {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="restaurants-section">
        {celebrating ? (
          <p className="restaurant-status">🎉 Locking in {winner.name}…</p>
        ) : renderResults ? (
          renderResults(displayedCuisine)
        ) : (
          <>
            <h3>Nearby {displayedCuisine.name} spots</h3>
            <SoloRestaurantsContainer cuisine={displayedCuisine} />
          </>
        )}
      </div>

      <button type="button" className="btn btn-restart" onClick={onRestart}>
        Restart
      </button>
      {secondaryAction && (
        <button type="button" className="btn btn-primary" onClick={secondaryAction.onClick}>
          {secondaryAction.label}
        </button>
      )}
    </div>
  )
}

export default ResultScreen
