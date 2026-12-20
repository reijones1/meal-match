import CuisineRow from './CuisineRow'

// Shown when a round ends without a strict majority: the host can play one sudden-death round
// with just these cuisines, or skip straight to picking one (TieBreakScreen).
function DrawScreen({ cuisines, interactive, breaking, onBreakTie, onSkip, roundLabel = null }) {
  return (
    <div className="tie-break">
      {roundLabel && <p className="round-label">{roundLabel}</p>}
      <h1>It's a draw.</h1>
      <p className="subline">
        {interactive
          ? 'These tied for the most votes. Play a sudden-death round with just these, or decide now.'
          : 'These tied for the most votes. Waiting for the host to decide what happens next…'}
      </p>

      <ul className="tie-grid">
        {cuisines.map((c) => (
          <li key={c.id}>
            <CuisineRow cuisine={c} />
          </li>
        ))}
      </ul>

      {interactive && (
        <div className="bottom-bar">
          <button type="button" className="btn btn-primary" onClick={onBreakTie} disabled={breaking}>
            {breaking ? 'Starting sudden death…' : 'Start sudden death'}
          </button>
          <button type="button" className="btn-text" onClick={onSkip} disabled={breaking}>
            Skip and decide now
          </button>
        </div>
      )}
    </div>
  )
}

export default DrawScreen
