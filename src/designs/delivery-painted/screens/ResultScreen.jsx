import { SoloRestaurantsContainer } from '../../../core/containers'
import { cuisineStyle } from '../cuisineThemes'
import TieBreakScreen from './TieBreakScreen'
import RisoImage from './RisoImage'
import { ResultsLoading } from './Loading'
import ScreenHeading from './ScreenHeading'

// The winner, as a white bottom sheet over the restaurant map. A strip of the winning
// cuisine's colour and its small image carry the cuisine through. Logic: core/hooks/useResult.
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
        <ScreenHeading>Nothing got a yes.</ScreenHeading>
        <p className="subline">Try another round.</p>
        <div className="bottom-bar">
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
        <button type="button" className="btn-text" onClick={onRestart}>
          {restartLabel}
        </button>
      </div>
    )
  }

  const loadingHeadline = renderResults
    ? `Everyone's voted. Finding ${winner.name} near the midpoint…`
    : `Finding ${winner.name} near you…`

  return (
    <div className="result-layout" style={cuisineStyle(winner)}>
      <div className="sheet">
        <span className="sheet-strip" aria-hidden="true" />
        <span className="sheet-handle" aria-hidden="true" />

        <div className="sheet-head">
          <div aria-live="polite">
            <ScreenHeading className="result-headline">{vote?.chosen?.name ?? winner.name} it is.</ScreenHeading>
            {vote ? (
              <p className="subline">{placeVote.message}</p>
            ) : (
              others.length > 0 && <p className="subline">{formatList(others.map((c) => c.name))} also in the running.</p>
            )}
          </div>
          <RisoImage cuisine={winner} size="thumb" />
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
    </div>
  )
}

function formatList(names) {
  const text = names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return names.length === 1 ? `${text} was` : `${text} were`
}

export default ResultScreen
