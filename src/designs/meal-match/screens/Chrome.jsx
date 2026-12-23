import ThemeToggle from './ThemeToggle'

const HOST_NOTICES = {
  gained: "You're now the host.",
  lost: 'Your phone went quiet, so someone else is the host now.',
}

// What this design puts at the top of every screen (inside the shared <div className="app">):
// the theme toggle in the corner and the notice when hosting changes.
function Chrome({ hostNotice }) {
  return (
    <>
      <ThemeToggle />
      {hostNotice && (
        <p className="notice" role="status">
          {HOST_NOTICES[hostNotice]}
        </p>
      )}
    </>
  )
}

export function RemovedFromGroup({ onHome }) {
  return (
    <div className="screen">
      <h1>You're no longer in this group.</h1>
      <p className="subline">The round carried on without you. You can join the next one with the same code.</p>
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
