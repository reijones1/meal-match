import { useState } from 'react'
import MembersMap from '../../../core/components/MembersMap'
import MapErrorBoundary from '../../../core/components/MapErrorBoundary'

// The lobby map (logic: core/hooks/useLobbyMap). Everyone sees everyone; the database decides
// how exact each point is (the host's are ~100 m, everyone else's about 1 km). `children` is a
// function that draws the member list, because "Location off" belongs next to each name.
function LobbyMap({ mapStatus, points, midpoint, locationStates, children }) {
  const [mapFailed, setMapFailed] = useState(false)
  const showMap = !mapFailed && points.length > 0

  return (
    <>
      <div className="lobby-map-block">
        {showMap ? (
          <MapErrorBoundary
            onError={() => setMapFailed(true)}
            fallback={<div className="lobby-map lobby-map-empty">The map couldn't load, but the group still works.</div>}
          >
            <MembersMap className="lobby-map" points={points} midpoint={midpoint} onError={() => setMapFailed(true)} />
          </MapErrorBoundary>
        ) : (
          <div className="lobby-map lobby-map-empty">
            {mapFailed
              ? "The map couldn't load, but the group still works."
              : mapStatus === 'denied'
                ? 'Turn on location to see the group on the map.'
                : 'Finding everyone…'}
          </div>
        )}
        <p className="lobby-hint">Everyone in this group can see roughly where you are.</p>
      </div>
      {children(locationStates)}
    </>
  )
}

export default LobbyMap
