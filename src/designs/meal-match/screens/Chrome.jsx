import ThemeToggle from './ThemeToggle'

// What this design puts at the top of every screen (inside the shared <div className="app">):
// the theme toggle in the corner and the "you're now the host" notice.
function Chrome({ showHostNotice }) {
  return (
    <>
      <ThemeToggle />
      {showHostNotice && (
        <p className="notice" role="status">
          The host left, so you're now the host.
        </p>
      )}
    </>
  )
}

export function RemovedFromGroup({ onHome }) {
  return (
    <div className="screen">
      <h1>You're no longer in this group.</h1>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onHome}>
          Back to home
        </button>
      </div>
    </div>
  )
}

export function HelpFallback() {
  return <div className="loading-bar" role="progressbar" aria-label="Loading" />
}

export default Chrome
