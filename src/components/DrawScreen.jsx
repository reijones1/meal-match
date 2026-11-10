// Shown when a swipe round ends without a strict majority: the host can play one rematch
// round with just these cuisines, or skip straight to picking one (TieBreakScreen).
function DrawScreen({ cuisines, interactive, breaking, onBreakTie, onSkip }) {
  return (
    <div className="tie-break">
      <h1>It's a draw.</h1>
      <p className="subline">
        {interactive
          ? 'These tied for the most votes. Play one more round with just these, or decide now.'
          : 'These tied for the most votes. Waiting for the host to decide what happens next…'}
      </p>

      <ul className="tie-grid">
        {cuisines.map((c) => (
          <li key={c.id}>
            <div className="tie-card tie-card-static">{c.name}</div>
          </li>
        ))}
      </ul>

      {interactive && (
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={onBreakTie} disabled={breaking}>
            {breaking ? 'Starting the rematch…' : 'Start a rematch round'}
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
