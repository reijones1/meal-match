import { SoloRestaurantsContainer } from '../../../core/containers'
import TieBreakScreen from './TieBreakScreen'
import { ResultsLoading } from './Loading'

function ResultScreen({
  onRestart,
  restartLabel = 'Restart',
  secondaryAction,
  renderResults,
  phase,
  liked,
  winner,
  others,
  displayedCuisine,
  setActiveCuisine,
  vote,
  placeVote,
  celebrating,
  setSelectedWinner,
  pickRandom,
}) {
  if (phase === 'none-liked') {
    return (
      <div className="results">
        <h1>Nothing got a yes.</h1>
        <p className="subline">Try another round.</p>
        <div className="actions">
          {secondaryAction && (
            <button type="button" className="btn btn-primary" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </button>
          )}
          <button type="button" className="btn-text" onClick={onRestart}>
            {restartLabel}
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'tiebreak') {
    return (
      <div className="results">
        <TieBreakScreen cuisines={liked} onPick={setSelectedWinner} onPickRandom={pickRandom} />
        <div className="actions">
          <button type="button" className="btn-text" onClick={onRestart}>
            {restartLabel}
          </button>
        </div>
      </div>
    )
  }

  const loadingHeadline = renderResults
    ? `Everyone's voted. Finding ${winner.name} near the midpoint…`
    : `Finding ${winner.name} near you…`

  return (
    <div className="results">
      <div aria-live="polite">
        <h1 className="result-headline">{vote?.chosen?.name ?? winner.name} it is.</h1>
        {vote ? (
          <p className="subline">{placeVote.message}</p>
        ) : (
          others.length > 0 && <p className="subline">Also in the running: {formatList(others.map((c) => c.name))}.</p>
        )}
      </div>

      {others.length > 0 && !celebrating && !vote && (
        <div className="also-liked">
          <p className="settings-label" id="see-restaurants-for">
            See restaurants for
          </p>
          <div className="cuisine-chip-row" role="group" aria-labelledby="see-restaurants-for">
            {[winner, ...others].map((c) => (
              <button
                key={c.id}
                type="button"
                className={`pill-tab${displayedCuisine.id === c.id ? ' pill-tab-active' : ''}`}
                aria-pressed={displayedCuisine.id === c.id}
                onClick={() => setActiveCuisine(c)}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <section className="restaurants-section" aria-label={`${displayedCuisine.name} restaurants`}>
        {celebrating ? (
          <ResultsLoading headline={loadingHeadline} />
        ) : renderResults ? (
          renderResults(displayedCuisine)
        ) : (
          <SoloRestaurantsContainer cuisine={displayedCuisine} />
        )}
      </section>

      <div className="text-actions">
        {secondaryAction && (
          <button type="button" className="btn-text" onClick={secondaryAction.onClick}>
            {secondaryAction.label}
          </button>
        )}
        <button type="button" className="btn-text" onClick={onRestart}>
          {restartLabel}
        </button>
      </div>
    </div>
  )
}

function formatList(names) {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export default ResultScreen
