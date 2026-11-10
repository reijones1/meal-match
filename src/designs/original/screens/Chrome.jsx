// What this design puts at the top of every screen (inside the shared <div className="app">):
// as before the restyle, no theme toggle, just a plain host notice.
function Chrome({ showHostNotice }) {
  return showHostNotice ? <p className="lobby-hint">The host left, so you're now the host.</p> : null
}

export function RemovedFromGroup({ onHome }) {
  return (
    <div className="lobby-screen">
      <h2>You're no longer in this group.</h2>
      <button type="button" className="btn btn-primary" onClick={onHome}>
        Back to home
      </button>
    </div>
  )
}

export function HelpFallback() {
  return <p className="restaurant-status">Loading…</p>
}

export default Chrome
