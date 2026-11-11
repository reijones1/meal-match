import { useState } from 'react'
import RestaurantMap from '../../../core/components/RestaurantMap'
import RestaurantMapModal from '../../../core/components/RestaurantMapModal'
import { RADIUS_OPTIONS_MILES, SORT_OPTIONS, TRAVEL_MODE_OPTIONS } from '../../../core/hooks/useSoloRestaurants'
import RestaurantCard from './RestaurantCard'
import AdjustSearchAreaPanel from './AdjustSearchAreaPanel'
import DirectionsButton from './DirectionsButton'
import { ResultsLoading } from './Loading'
import MapHero from './MapHero'

const TOP_COUNT = 3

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
  selectedRestaurant,
  handleManualLocationSubmit,
  handleApplySearchArea,
}) {
  // Top 3 first (#1 large, #2 and #3 as smaller rows); the rest are one tap away.
  const [showAll, setShowAll] = useState(false)
  if (locationStatus === 'locating') {
    return <ResultsLoading headline="Finding your location…" />
  }

  if (locationStatus === 'denied' && !coords) {
    return (
      <div className="location-fallback">
        <p className="restaurant-status">{locationErrorMessage} Enter a location instead to see nearby restaurants.</p>
        <form className="location-fallback-form" onSubmit={handleManualLocationSubmit}>
          <label className="field">
            <span className="field-label">Location</span>
            <input
              type="text"
              className="room-code-input"
              placeholder="City, neighbourhood or address"
              value={manualLocationInput}
              onChange={(event) => setManualLocationInput(event.target.value)}
            />
          </label>
          {manualLocationError && <p className="form-error">{manualLocationError}</p>}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={manualLocationChecking || !manualLocationInput.trim()}
          >
            {manualLocationChecking ? 'Searching…' : 'Use this location'}
          </button>
        </form>
      </div>
    )
  }


  return (
    <>
      <div className="adjust-search-row">
        <p className="radius-label">
          {areaLabel ?? 'Near you'} · within {radiusMiles} mi
        </p>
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

      <div className="pill-tabs" role="group" aria-label="Search radius">
        {RADIUS_OPTIONS_MILES.map((r) => (
          <button
            key={r}
            type="button"
            className={`pill-tab${radiusMiles === r ? ' pill-tab-active' : ''}`}
            aria-pressed={radiusMiles === r}
            onClick={() => setRadiusMiles(r)}
          >
            {r} mi
          </button>
        ))}
      </div>

      {searchStatus === 'searching' && <ResultsLoading headline={`Finding ${cuisine.name} near you…`} />}
      {searchStatus === 'error' && <p className="restaurant-status restaurant-error">{searchError}</p>}
      {searchStatus === 'success' && restaurants.length === 0 && allClosedRightNow && (
        <p className="restaurant-status">No matching restaurants are open right now.</p>
      )}
      {searchStatus === 'success' && restaurants.length === 0 && !allClosedRightNow && (
        <p className="restaurant-status">
          No {cuisine.name} restaurants found within {radiusMiles} mi.
        </p>
      )}

      {searchStatus === 'success' && restaurants.length > 0 && (
        <MapHero>
          <RestaurantMap
            variant="preview"
            userLocation={coords}
            restaurants={sortedRestaurants}
            activeId={activeId}
            onMarkerClick={setActiveId}
            onExpandRequest={() => setMapExpanded(true)}
          />
        </MapHero>
      )}

      {mapExpanded && (
        <RestaurantMapModal
          userLocation={coords}
          restaurants={sortedRestaurants}
          activeId={activeId}
          onSelect={setActiveId}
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
                aria-pressed={travelMode === option.id}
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
                aria-pressed={sortMode === option.id}
                onClick={() => setSortMode(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <ol className="restaurant-list">
            {(showAll ? sortedRestaurants : sortedRestaurants.slice(0, TOP_COUNT)).map((r, index) => (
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
          </ol>
          {sortedRestaurants.length > TOP_COUNT && (
            <button type="button" className="btn-text" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show top 3' : `See all ${sortedRestaurants.length} places`}
            </button>
          )}

          <div className="bottom-bar">
            <DirectionsButton restaurant={selectedRestaurant} origin={coords} travelMode={travelMode} />
          </div>
        </>
      )}
    </>
  )
}

export default RestaurantResults
