import MembersMap from '../../../core/components/MembersMap'
import { DELIVERY_ENABLED } from '../../../lib/features'
import { ChevronRightIcon, MapPinIcon } from './icons'

const TRAVEL_CHIPS = [
  { id: 'WALKING', label: 'Walk' },
  { id: 'TRANSIT', label: 'Transit' },
  { id: 'DRIVING', label: 'Drive' },
]

// Home's location row (logic: core/hooks/lab/useAreaName). The chevron is a placeholder for a
// "change location" picker that doesn't exist yet, so the row isn't a button.
export function HomeLocation({ status, area }) {
  const label =
    status === 'ready' ? area : status === 'locating' ? 'Finding your area…' : status === 'denied' ? 'Location off' : 'Near you'
  return (
    <div className="location-row" aria-live="polite">
      <MapPinIcon />
      <span className="location-name">{label}</span>
      <ChevronRightIcon className="location-chevron" />
    </div>
  )
}

// Delivery can't be chosen while it's switched off (lib/features.js); it shows as a placeholder.
function DeliveryChip({ onDark = false }) {
  return (
    <button type="button" className={`chip${onDark ? ' chip-on-cuisine' : ''}`} aria-disabled={!DELIVERY_ENABLED || undefined}>
      Delivery
      {!DELIVERY_ENABLED && (
        <>
          {' '}
          <span className="coming-soon">(soon)</span>
        </>
      )}
    </button>
  )
}

// Home's travel-mode chips (logic: core/hooks/lab/useTravelPreference). The choice becomes the
// group's travel mode when you start one.
export function TravelPreferenceChips({ travelMode, chooseTravelMode, onDark = false }) {
  return (
    <div className="chips" role="group" aria-label="How are you getting there?">
      {TRAVEL_CHIPS.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`chip${onDark ? ' chip-on-cuisine' : ''}${travelMode === c.id ? ' chip-selected' : ''}`}
          aria-pressed={travelMode === c.id}
          onClick={() => chooseTravelMode(c.id)}
        >
          {c.label}
        </button>
      ))}
      <DeliveryChip onDark={onDark} />
    </div>
  )
}

// The group's travel mode on the Swipe screen (logic: core/hooks/lab/useGroupTravelMode).
// Only the host can change it.
export function GroupTravelChips({ travelMode, chooseTravelMode, canChange }) {
  if (!travelMode) return null
  return (
    <div className="chips" role="group" aria-label="Travel mode">
      {TRAVEL_CHIPS.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`chip chip-on-cuisine${travelMode === c.id ? ' chip-selected' : ''}`}
          aria-pressed={travelMode === c.id}
          aria-disabled={!canChange || undefined}
          onClick={() => canChange && chooseTravelMode(c.id)}
        >
          {c.label}
        </button>
      ))}
      <DeliveryChip onDark />
    </div>
  )
}

// The lobby map (logic: core/hooks/lab/useLobbyMap). Only the host can see everyone's location,
// so for everyone else it shows just them, with the midpoint left for the host's view.
export function LobbyMap({ mapStatus, points, midpoint, seesEveryone }) {
  return (
    <div className="lobby-map">
      {mapStatus === 'ready' && points.length > 0 ? (
        <MembersMap className="lobby-map-canvas" points={points} midpoint={midpoint} />
      ) : (
        <div className="lobby-map-canvas skeleton" aria-hidden="true" />
      )}
      {mapStatus === 'denied' && <p className="map-caption">Turn on location to see yourself on the map.</p>}
      {mapStatus === 'ready' && !seesEveryone && (
        <p className="map-caption">Only the host's map shows everyone and the midpoint.</p>
      )}
    </div>
  )
}

// "3 of 4 said yes · Thai came second" (logic: core/hooks/lab/useVoteSummary).
export function VoteSummary({ summary, fallback }) {
  if (!summary) return fallback ? <p className="subline">{fallback}</p> : null
  const { yesCount, voterCount, runnerUp } = summary
  return (
    <p className="subline">
      {yesCount} of {voterCount} said yes{runnerUp ? ` · ${runnerUp} came second` : ''}
    </p>
  )
}
