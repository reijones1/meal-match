import MapHero from './MapHero'

// Shared loading pieces: a thin progress bar pinned to the top, and skeleton blocks in
// --surface shaped like what's coming. They pulse gently unless reduced motion is on.

const ROW_WIDTHS = [
  ['72%', '48%'],
  ['60%', '38%'],
  ['80%', '52%'],
]

export function LoadingBar({ label = 'Loading' }) {
  return <div className="loading-bar" role="progressbar" aria-label={label} />
}

export function SkeletonRows({ count = 3, avatars = false }) {
  return (
    <div className="skeleton-rows" aria-hidden="true">
      {ROW_WIDTHS.slice(0, count).map(([first, second], i) =>
        avatars ? (
          <div key={i} className="member-skeleton">
            <span className="skeleton skeleton-avatar" />
            <span className="skeleton skeleton-line" style={{ width: first }} />
          </div>
        ) : (
          <div key={i} className="skeleton-row">
            <span className="skeleton skeleton-thumb" />
            <span className="skeleton-lines">
              <span className="skeleton skeleton-line" style={{ width: first }} />
              <span className="skeleton skeleton-line" style={{ width: second }} />
            </span>
          </div>
        ),
      )}
    </div>
  )
}

// Waiting on Places / travel times: a specific headline, the map's place as a skeleton behind
// the sheet, then three skeleton rows.
export function ResultsLoading({ headline, showMap = true }) {
  return (
    <div className="loading-state" role="status">
      <LoadingBar label={headline} />
      {showMap && (
        <MapHero>
          <div className="skeleton skeleton-map" aria-hidden="true" />
        </MapHero>
      )}
      <h2>{headline}</h2>
      <SkeletonRows />
    </div>
  )
}
