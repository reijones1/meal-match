import { ShuffleIcon } from './icons'
import CuisineRow from './CuisineRow'
import ScreenHeading from './ScreenHeading'

// `onPickRandom` ("Just pick for us") comes from the shared hooks, so every design picks the
// same way. `solo`: one person who liked several, rather than a group that tied.
function TieBreakScreen({ cuisines, onPick, onPickRandom, interactive = true, roundLabel = null, solo = false }) {
  return (
    <div className="tie-break">
      {roundLabel && <p className="round-label">{roundLabel}</p>}
      <ScreenHeading>{solo ? `You liked ${cuisines.length}.` : "It's a tie."}</ScreenHeading>
      <p className="subline">{interactive ? 'Pick one to see restaurants.' : 'Waiting for the host to pick one…'}</p>

      <ul className="tie-grid">
        {cuisines.map((c) => (
          <li key={c.id}>
            <CuisineRow cuisine={c} onPick={interactive ? onPick : null} />
          </li>
        ))}
      </ul>

      {interactive && (
        <div className="bottom-bar">
          <button type="button" className="btn btn-primary" onClick={onPickRandom}>
            <ShuffleIcon /> {solo ? 'Just pick for me' : 'Just pick for us'}
          </button>
        </div>
      )}
    </div>
  )
}

export default TieBreakScreen
