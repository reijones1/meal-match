import { ShuffleIcon } from './icons'

// `onPickRandom` ("Just pick for us") comes from the shared hooks, so every design picks the
// same way.
function TieBreakScreen({ cuisines, onPick, onPickRandom, interactive = true }) {
  return (
    <div className="tie-break">
      <h1>It's a tie.</h1>
      <p className="subline">{interactive ? 'Pick one to see restaurants.' : 'Waiting for the host to pick one…'}</p>

      <ul className="tie-grid">
        {cuisines.map((c) => (
          <li key={c.id}>
            {interactive ? (
              <button type="button" className="tie-card" onClick={() => onPick(c)}>
                {c.name}
              </button>
            ) : (
              <div className="tie-card tie-card-static">{c.name}</div>
            )}
          </li>
        ))}
      </ul>

      {interactive && (
        <button type="button" className="btn btn-primary" onClick={onPickRandom}>
          <ShuffleIcon /> Just pick for us
        </button>
      )}
    </div>
  )
}

export default TieBreakScreen
