import { SoloRestaurantsContainer } from '../../../core/containers'
import { cuisineStyle } from '../cuisineThemes'
import TieBreakScreen from './TieBreakScreen'
import RisoImage from './RisoImage'
import { ResultsLoading } from './Loading'
import ScreenHeading from './ScreenHeading'
import { listNames } from '../listNames'

// The winner, as a white bottom sheet over the restaurant map. A strip of the winning
// cuisine's colour and its small image carry the cuisine through. Logic: core/hooks/useResult.
// `restartFirst`: on your own, trying again is the main thing to do when nothing got a yes.
// `yesCount` (groups): { yes, of }, how many people said yes to the winner, or null.
function ResultScreen({
  onRestart,
  restartLabel = 'Restart',
  restartFirst = false,
  yesCount = null,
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
  pickedPlace,
  setPickedPlace,
}) {
  if (phase === 'none-liked') {
    const restart = { label: restartLabel, onClick: onRestart }
    const [main, other] = restartFirst ? [restart, secondaryAction] : [secondaryAction, restart]
    return (
      <div className="results">
        <ScreenHeading>Nothing got a yes.</ScreenHeading>
        <p className="subline">Try another round.</p>
        <div className="bottom-bar">
          {main && (
            <button type="button" className="btn btn-primary" onClick={main.onClick}>
              {main.label}
            </button>
          )}
          {other && (
            <button type="button" className="btn-text" onClick={other.onClick}>
              {other.label}
            </button>
          )}
        </div>
      </div>
    )
  }

  // Only on your own: a group's ties are on GroupResultsScreen.
  if (phase === 'tiebreak') {
    return (
      <div className="results">
        <TieBreakScreen cuisines={liked} onPick={setSelectedWinner} onPickRandom={pickRandom} solo />
        <button type="button" className="btn-text" onClick={onRestart}>
          {restartLabel}
        </button>
      </div>
    )
  }

  const loadingHeadline = renderResults
    ? `Everyone's voted. Finding ${winner.name} near your group…`
    : `Finding ${winner.name} near you…`

  return (
    <div className="result-layout" style={cuisineStyle(winner)}>
      <div className="sheet">
        <span className="sheet-strip" aria-hidden="true" />
        <span className="sheet-handle" aria-hidden="true" />

        <div className="sheet-head">
          <div aria-live="polite">
            <ScreenHeading className="result-headline">{vote?.chosen?.name ?? pickedPlace?.name ?? winner.name} it is.</ScreenHeading>
            {yesCount && !vote?.chosen && (
              <p className="subline">
                {yesCount.yes} of {yesCount.of} said yes.
              </p>
            )}
            {vote ? (
              <p className="subline">{placeVote.message}</p>
            ) : pickedPlace ? (
              <p className="subline">This is the place.</p>
            ) : (
              others.length > 0 && <p className="subline">{formatList(others.map((c) => c.name))} also in the running.</p>
            )}
          </div>
          <RisoImage cuisine={winner} size="thumb" />
        </div>

        {others.length > 0 && !celebrating && !vote && !pickedPlace && (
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
            <SoloRestaurantsContainer cuisine={displayedCuisine} pickedPlace={pickedPlace} setPickedPlace={setPickedPlace} />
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
  return `${listNames(names)} ${names.length === 1 ? 'was' : 'were'}`
}

export default ResultScreen
