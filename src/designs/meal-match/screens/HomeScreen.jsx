// The preview card is illustrative only: made-up places, not live data.
const PREVIEW_ROWS = [
  { name: 'Kinboshi Ramen', time: '9–14 min' },
  { name: 'Tsuru Noodle Bar', time: '11–17 min' },
  { name: 'Hachi Yokocho', time: '12–20 min' },
]

function HomeScreen({ onCreateGroup, onJoinGroup, onPlaySolo, onHowItWorks }) {
  return (
    <div className="screen home-screen">
      <h1>Find a restaurant your whole group agrees on.</h1>
      <p className="subline">
        Everyone swipes on cuisines. Meal Match picks the place that's fairest on everyone's journey.
      </p>

      <figure className="preview-card" aria-label="Example result">
        <p className="display preview-card-headline">Ramen it is.</p>
        <p className="preview-card-sub">3 of 4 said yes</p>
        <ol className="preview-card-list">
          {PREVIEW_ROWS.map((row, index) => (
            <li key={row.name}>
              <span className="rank">{index + 1}</span>
              <span>{row.name}</span>
              <span className="time">{row.time}</span>
            </li>
          ))}
        </ol>
      </figure>

      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onCreateGroup}>
          Start a group
        </button>
        <button type="button" className="btn-text" onClick={onJoinGroup}>
          Have a code? Join a group
        </button>
        <div className="text-actions">
          <button type="button" className="btn-text" onClick={onPlaySolo}>
            Play solo
          </button>
          <button type="button" className="btn-text" onClick={onHowItWorks}>
            How it works
          </button>
        </div>
      </div>
    </div>
  )
}

export default HomeScreen
