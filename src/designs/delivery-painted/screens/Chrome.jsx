import ScreenHeading from './ScreenHeading'

const HOST_NOTICES = {
  gained: "You're now the host.",
  lost: 'Your phone went quiet, so someone else is the host now.',
}

// What this design puts at the top of every screen (inside the shared <div className="app">):
// just the notice when hosting changes. Light only, so no theme toggle.
function Chrome({ hostNotice }) {
  return hostNotice ? (
    <p className="notice" role="status">
      {HOST_NOTICES[hostNotice]}
    </p>
  ) : null
}

export function RemovedFromGroup({ onHome }) {
  return (
    <div className="screen">
      <ScreenHeading>You're no longer in this group.</ScreenHeading>
      <p className="subline">The round carried on without you. You can join the next one with the same code.</p>
      <div className="bottom-bar">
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
