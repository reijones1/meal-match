import RestaurantMap from '../../../core/components/RestaurantMap'
import RestaurantMapModal from '../../../core/components/RestaurantMapModal'
import { RADIUS_OPTIONS_MILES, SORT_OPTIONS } from '../../../core/hooks/useSoloRestaurants'
import RestaurantCard from './RestaurantCard'
import AdjustSearchAreaPanel from './AdjustSearchAreaPanel'
import DirectionsButton from './DirectionsButton'
import { Answer, Facts, Photo } from './PlaceVote'
import { ResultsLoading } from './Loading'
import MapHero from './MapHero'

// The first three places, one of which they pick: a group's vote (PlaceVote) for one person.
function Shortlist({ places, travelMode, onPick }) {
  return (
    <ol className="restaurant-list">
      {places.map((place, index) => (
        <li key={place.id} className="restaurant-item restaurant-item-featured">
          <span className="restaurant-index">{index + 1}</span>
          <Photo url={place.photoUrl} className="restaurant-photo" />
          <div className="restaurant-info">
            <h2 className="restaurant-name">{place.name}</h2>
            <Facts place={place} travelMode={travelMode} />
          </div>
          <button type="button" className="btn btn-vote" onClick={() => onPick(place)}>
            Pick {place.name}
          </button>
        </li>
      ))}
    </ol>
  )
}

function RestaurantResults({
  cuisine,
  pickedPlace,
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
  shortlist,
  mapRestaurants,
  browsing,
  setBrowsing,
  soloMembers,
  selectedRestaurant,
  handlePick,
  handleUnpick,
  handleRetrySearch,
  sent,
  chatText,
  handleSend,
  handleManualLocationSubmit,
  handleApplySearchArea,
}) {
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
          {manualLocationError && <p className="form-error" role="alert">{manualLocationError}</p>}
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

  const hasPlaces = searchStatus === 'success' && restaurants.length > 0

  return (
    <>
      {browsing && !pickedPlace && hasPlaces && (
        <button type="button" className="btn-text" onClick={() => setBrowsing(false)}>
          Back to the first three
        </button>
      )}

      {!pickedPlace && (
        <div className="adjust-search-row">
          <p className="radius-label">
            {areaLabel ?? 'Near you'} · within {radiusMiles} mi
          </p>
          <button type="button" className="btn-link" onClick={() => setPanelOpen(true)}>
            Adjust search area
          </button>
        </div>
      )}

      {panelOpen && (
        <AdjustSearchAreaPanel
          members={soloMembers}
          applying={applying}
          applyError={applyError}
          showAnchorTab={false}
          onApply={handleApplySearchArea}
          onClose={() => setPanelOpen(false)}
          radius={{ options: RADIUS_OPTIONS_MILES, current: radiusMiles, busy: false, onSelect: setRadiusMiles }}
        />
      )}

      {searchStatus === 'searching' && <ResultsLoading headline={`Finding ${cuisine.name} near you…`} />}
      {searchStatus === 'error' && (
        <>
          <p className="restaurant-status restaurant-error" role="alert">{searchError}</p>
          <button type="button" className="btn btn-primary" onClick={handleRetrySearch}>
            Try again
          </button>
        </>
      )}
      {searchStatus === 'success' && restaurants.length === 0 && allClosedRightNow && (
        <p className="restaurant-status">No matching restaurants are open right now.</p>
      )}
      {searchStatus === 'success' && restaurants.length === 0 && !allClosedRightNow && (
        <p className="restaurant-status">
          No {cuisine.name} restaurants found within {radiusMiles} mi.
        </p>
      )}

      {/* The same map from the first three to the answer: Google charges for each new one. */}
      {hasPlaces && (
        <MapHero>
          <RestaurantMap
            variant="preview"
            userLocation={coords}
            restaurants={mapRestaurants}
            activeId={activeId}
            onMarkerClick={setActiveId}
            shortlist={Boolean(pickedPlace) || !browsing}
            onExpandRequest={() => setMapExpanded(true)}
          />
        </MapHero>
      )}

      {mapExpanded && (
        <RestaurantMapModal
          userLocation={coords}
          restaurants={mapRestaurants}
          activeId={activeId}
          onSelect={setActiveId}
          shortlist={Boolean(pickedPlace) || !browsing}
          travelMode={travelMode}
          onClose={() => setMapExpanded(false)}
        />
      )}

      {hasPlaces && pickedPlace && (
        <div className="place-vote">
          <Answer place={pickedPlace} travelMode={travelMode} origin={coords} sent={sent} chatText={chatText} handleSend={handleSend} solo />
          <div className="text-actions">
            <button type="button" className="btn-text" onClick={handleUnpick}>
              Pick somewhere else
            </button>
          </div>
        </div>
      )}

      {hasPlaces && !pickedPlace && (
        <>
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

          {!browsing && (
            <div className="place-vote">
              <Shortlist places={shortlist} travelMode={travelMode} onPick={handlePick} />
              {sortedRestaurants.length > shortlist.length && (
                <div className="text-actions">
                  <button type="button" className="btn-text" onClick={() => setBrowsing(true)}>
                    See all {sortedRestaurants.length} places
                  </button>
                </div>
              )}
            </div>
          )}

          {browsing && (
            <>
              <ol className="restaurant-list">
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
              </ol>

              <div className="bottom-bar">
                <DirectionsButton restaurant={selectedRestaurant} origin={coords} travelMode={travelMode} named />
              </div>
            </>
          )}
        </>
      )}
    </>
  )
}

export default RestaurantResults
