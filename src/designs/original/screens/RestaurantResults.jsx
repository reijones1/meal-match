import RestaurantMap from '../../../core/components/RestaurantMap'
import RestaurantMapModal from '../../../core/components/RestaurantMapModal'
import { RADIUS_OPTIONS_MILES } from '../../../core/hooks/useSoloRestaurants'
import RestaurantCard from './RestaurantCard'
import AdjustSearchAreaPanel from './AdjustSearchAreaPanel'

// This design's own wording for the shared options.
const SORT_OPTIONS = [
  { id: 'best', label: 'Best' },
  { id: 'cheapest', label: 'Cheapest' },
  { id: 'closest', label: 'Closest' },
]

const TRAVEL_MODE_OPTIONS = [
  { id: 'WALKING', label: 'Walking' },
  { id: 'TRANSIT', label: 'Public Transport' },
  { id: 'DRIVING', label: 'Driving' },
]

function RestaurantResults({
  cuisine,
  coords,
  locationStatus,
  locationErrorMessage,
  manualLocationInput,
  setManualLocationInput,
  manualLocationChecking,
  manualLocationError,
  searchStatus,
  searchError,
  restaurants,
  allClosedRightNow,
  travelMode,
  setTravelMode,
  travelTimeError,
  sortMode,
  setSortMode,
  radiusMiles,
  setRadiusMiles,
  activeId,
  setActiveId,
  mapExpanded,
  setMapExpanded,
  panelOpen,
  setPanelOpen,
  applying,
  applyError,
  areaLabel,
  sortedRestaurants,
  soloMembers,
  handleManualLocationSubmit,
  handleApplySearchArea,
}) {
  if (locationStatus === 'locating') {
    return <p className="restaurant-status">Finding your location…</p>
  }

  if (locationStatus === 'denied' && !coords) {
    return (
      <div className="location-fallback">
        <p className="restaurant-status restaurant-error">
          {locationErrorMessage} Enter a location instead to see nearby restaurants.
        </p>
        <form className="location-fallback-form" onSubmit={handleManualLocationSubmit}>
          <input
            type="text"
            className="room-code-input"
            placeholder="City, neighborhood, or address"
            value={manualLocationInput}
            onChange={(event) => setManualLocationInput(event.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={manualLocationChecking || !manualLocationInput.trim()}
          >
            {manualLocationChecking ? 'Searching…' : 'Use this location'}
          </button>
        </form>
        {manualLocationError && <p className="form-error">{manualLocationError}</p>}
      </div>
    )
  }


  return (
    <>
      <div className="adjust-search-row">
        {areaLabel && <p className="lobby-hint">{areaLabel}</p>}
        <button type="button" className="btn-link" onClick={() => setPanelOpen(true)}>
          Adjust search area
        </button>
      </div>

      {panelOpen && (
        <AdjustSearchAreaPanel
          members={soloMembers}
          applying={applying}
          applyError={applyError}
          showAnchorTab={false}
          onApply={handleApplySearchArea}
          onClose={() => setPanelOpen(false)}
        />
      )}

      <div className="radius-control">
        <p className="radius-label">Showing results within {radiusMiles} mi</p>
        <div className="pill-tabs" role="group" aria-label="Search radius">
          {RADIUS_OPTIONS_MILES.map((r) => (
            <button
              key={r}
              type="button"
              className={`pill-tab${radiusMiles === r ? ' pill-tab-active' : ''}`}
              onClick={() => setRadiusMiles(r)}
            >
              {r} mi
            </button>
          ))}
        </div>
      </div>

      {searchStatus === 'searching' && (
        <p className="restaurant-status">Looking for {cuisine.name} restaurants nearby…</p>
      )}
      {searchStatus === 'error' && <p className="restaurant-status restaurant-error">{searchError}</p>}
      {searchStatus === 'success' && restaurants.length === 0 && allClosedRightNow && (
        <p className="restaurant-status">No matching restaurants are open right now.</p>
      )}
      {searchStatus === 'success' && restaurants.length === 0 && !allClosedRightNow && (
        <p className="restaurant-status">
          No {cuisine.name} restaurants found within {radiusMiles} mi.
        </p>
      )}

      {(searchStatus === 'searching' || searchStatus === 'success') && restaurants.length > 0 && (
        <RestaurantMap
          variant="preview"
          userLocation={coords}
          restaurants={sortedRestaurants}
          activeId={activeId}
          onMarkerClick={setActiveId}
          cuisineEmoji={cuisine.emoji}
          onExpandRequest={() => setMapExpanded(true)}
        />
      )}

      {mapExpanded && (
        <RestaurantMapModal
          userLocation={coords}
          restaurants={sortedRestaurants}
          activeId={activeId}
          onSelect={setActiveId}
          cuisineEmoji={cuisine.emoji}
          travelMode={travelMode}
          onClose={() => setMapExpanded(false)}
        />
      )}

      {searchStatus === 'success' && restaurants.length > 0 && (
        <>
          <div className="pill-tabs" role="group" aria-label="Travel mode">
            {TRAVEL_MODE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`pill-tab${travelMode === option.id ? ' pill-tab-active' : ''}`}
                onClick={() => setTravelMode(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          {travelTimeError && <p className="restaurant-status">{travelTimeError} Showing straight-line distance instead.</p>}

          <div className="pill-tabs" role="group" aria-label="Sort restaurants">
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`pill-tab${sortMode === option.id ? ' pill-tab-active' : ''}`}
                onClick={() => setSortMode(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <ul className="restaurant-list">
            {sortedRestaurants.map((r, index) => (
              <li key={r.id}>
                <RestaurantCard
                  restaurant={r}
                  index={index}
                  active={r.id === activeId}
                  onSelect={setActiveId}
                  userLocation={coords}
                  travelMode={travelMode}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

export default RestaurantResults
