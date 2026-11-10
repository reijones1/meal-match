import { useEffect, useState } from 'react'
import RestaurantResults from './RestaurantResults'
import TieBreakScreen from './TieBreakScreen'
import { ResultsLoading } from './Loading'

// However the winner got decided — auto (only one liked), tie-break tap, or a group majority/
// rematch resolving elsewhere and flowing in via props — this is the one place they all land,
// so the short pause before restaurants load only needs to live here once.
const CELEBRATION_MS = 1100

// `predeterminedWinner` is how group mode hands in a winner that's already been decided (by
// its own majority/tiebreak system, before this component ever mounts) — when set, the
// liked/tie-break logic below is only used to derive "also in the running" runner-ups, never
// to decide the winner itself or to prompt a redundant tie-break screen.
function ResultScreen({ cuisines, answers, onRestart, restartLabel = 'Restart', secondaryAction, renderResults, predeterminedWinner }) {
  const liked = cuisines.filter((c) => answers[c.id])
  const [selectedWinner, setSelectedWinner] = useState(null)
  const [activeCuisine, setActiveCuisine] = useState(null)
  const [celebrating, setCelebrating] = useState(false)

  const winner = predeterminedWinner ?? (liked.length === 1 ? liked[0] : selectedWinner)

  // Depends on winner?.id (a stable primitive), not `winner` itself — a parent re-render can
  // hand this a new-but-equivalent winner object (GroupResultsScreen does this, e.g. while
  // recordSessionResult is still settling), and keying off the object reference would re-run
  // this on every such render, restarting the celebration each time instead of only once per
  // actual result. Deliberately no extra "already celebrated" ref guard on top of that — this
  // effect is naturally idempotent (mount, clean up, and run again always ends with exactly
  // one live timer that clears `celebrating`), and a ref guard here actually breaks that: it
  // survives the mount/cleanup/remount pair React's StrictMode does once in dev, so the
  // second run sees "already celebrated" and skips scheduling a replacement for the one the
  // cleanup just cancelled — leaving `celebrating` stuck true forever.
  useEffect(() => {
    if (!winner) return
    setCelebrating(true)
    const timer = setTimeout(() => setCelebrating(false), CELEBRATION_MS)
    return () => clearTimeout(timer)
  }, [winner?.id])

  if (liked.length === 0) {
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

  if (!predeterminedWinner && liked.length > 1 && !winner) {
    return (
      <div className="results">
        <TieBreakScreen cuisines={liked} onPick={setSelectedWinner} />
        <div className="actions">
          <button type="button" className="btn-text" onClick={onRestart}>
            {restartLabel}
          </button>
        </div>
      </div>
    )
  }

  const others = liked.filter((c) => c.id !== winner.id)
  const displayedCuisine = activeCuisine ?? winner
  const loadingHeadline = renderResults
    ? `Everyone's voted. Finding ${winner.name} near the midpoint…`
    : `Finding ${winner.name} near you…`

  return (
    <div className="results">
      <div>
        <h1 className="result-headline">{winner.name} it is.</h1>
        {others.length > 0 && (
          <p className="subline">Also in the running: {formatList(others.map((c) => c.name))}.</p>
        )}
      </div>

      {others.length > 0 && !celebrating && (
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
          <RestaurantResults cuisine={displayedCuisine} />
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
