import { useState } from 'react'
import RestaurantMap from '../../../core/components/RestaurantMap'
import RestaurantMapModal from '../../../core/components/RestaurantMapModal'
import {
  RADIUS_OPTIONS_MILES,
  RESULTS_TABS,
  SORT_OPTIONS,
  TRAVEL_MODE_OPTIONS,
} from '../../../core/hooks/useGroupRestaurants'
import RestaurantCard from './RestaurantCard'
import DeliveryRestaurantCard from './DeliveryRestaurantCard'
import AdjustSearchAreaPanel from './AdjustSearchAreaPanel'
import DirectionsButton from './DirectionsButton'
import { ResultsLoading } from './Loading'
import MapHero from './MapHero'
import DeliveryLink from './DeliveryLink'

const TOP_COUNT = 3

function GroupRestaurantResults({
  cuisine,
  isHost,
  groupRow,
  members,
  loading,
  computeError,
  myLocation,
  isWinnerCuisine,
  previewError,
  activeTab,
  setActiveTab,
  sortMode,
  setSortMode,
  activeId,
  setActiveId,
  mapExpanded,
  setMapExpanded,
  panelOpen,
  setPanelOpen,
  applying,
  applyError,
  radiusBusy,
  showingMore,
  travelMode,
  currentRadius,
  nextRadiusTier,
  activeRow,
  restaurants,
  sortedRestaurants,
  deliveryRestaurants,
  areaLabel,
  mapCenter,
  searching,
  selectedRestaurant,
  handleOpenPanel,
  handleApplySearchArea,
  handleSelectTravelMode,
  handleSelectRadius,
  handleShowMore,
}) {
  // Top 3 first (#1 large, #2 and #3 as smaller rows); the rest are one tap away.
  const [showAll, setShowAll] = useState(false)
  const loadingHeadline = isWinnerCuisine
    ? `Everyone's voted. Finding ${cuisine.name} near the midpoint…`
    : `Finding ${cuisine.name} near the midpoint…`

  if (loading || !groupRow) {
    return <ResultsLoading headline={loadingHeadline} />
  }

  return (
    <>
      <div className="results-tabbar" role="tablist" aria-label="Results view">
        {RESULTS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-disabled={tab.comingSoon || undefined}
            className={`results-tabbar-item${activeTab === tab.id ? ' results-tabbar-item-active' : ''}`}
            onClick={() => !tab.comingSoon && setActiveTab(tab.id)}
          >
            {tab.label}
            {tab.comingSoon && (
              <>
                {' '}
                <span className="coming-soon">(coming soon)</span>
              </>
            )}
          </button>
        ))}
      </div>

      {/* Search area/radius/travel-mode are session-wide settings tied to the group's actual
          winner — previewing a runner-up shows that same shared search from a fixed snapshot
          of the current settings, without exposing controls that would otherwise look like
          they're adjusting the *session's* search when they're really just about to switch
          back to the winner anyway. */}
      {isWinnerCuisine && (
        <>
          <div className="adjust-search-row">
            <p className="radius-label">
              {areaLabel ?? 'Searching from the midpoint'} · within {currentRadius} mi
            </p>
            {isHost && (
              <button type="button" className="btn-link" onClick={handleOpenPanel}>
                Adjust search area
              </button>
            )}
          </div>

          {panelOpen && (
            <AdjustSearchAreaPanel
              members={members}
              currentAnchorId={groupRow.search_mode === 'anchor' ? groupRow.search_anchor_member_id : null}
              applying={applying}
              applyError={applyError}
              onApply={handleApplySearchArea}
              onClose={() => setPanelOpen(false)}
            />
          )}

          {isHost && (
            <div className="pill-tabs" role="group" aria-label="Search radius">
              {RADIUS_OPTIONS_MILES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`pill-tab${currentRadius === r ? ' pill-tab-active' : ''}`}
                  aria-pressed={currentRadius === r}
                  disabled={radiusBusy || showingMore}
                  onClick={() => handleSelectRadius(r)}
                >
                  {r} mi
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {!isWinnerCuisine && areaLabel && <p className="radius-label">{areaLabel}</p>}

      {isWinnerCuisine
        ? computeError && <p className="restaurant-status restaurant-error">{computeError}</p>
        : previewError && <p className="restaurant-status restaurant-error">{previewError}</p>}

      {searching && <ResultsLoading headline={loadingHeadline} />}

      {activeRow && restaurants.length === 0 && (
        <p className="restaurant-status">No {cuisine.name} restaurants found for the group. Try adjusting the search area.</p>
      )}

      {activeTab === 'restaurants' && (
        <>
          {activeRow && restaurants.length > 0 && mapCenter && (
            <MapHero>
              <RestaurantMap
              variant="preview"
              userLocation={mapCenter}
              restaurants={sortedRestaurants}
              activeId={activeId}
              onMarkerClick={setActiveId}
              muted={!isWinnerCuisine}
              onExpandRequest={() => setMapExpanded(true)}
              />
            </MapHero>
          )}

          {mapExpanded && mapCenter && (
            <RestaurantMapModal
              userLocation={mapCenter}
              restaurants={sortedRestaurants}
              activeId={activeId}
              onSelect={setActiveId}
              muted={!isWinnerCuisine}
              travelMode={travelMode}
              groupMode
              onClose={() => setMapExpanded(false)}
            />
          )}

          {activeRow && restaurants.length > 0 && (
            <>
              {isWinnerCuisine && !isHost && (
                <p className="radius-label">
                  Travel mode: {TRAVEL_MODE_OPTIONS.find((option) => option.id === travelMode)?.label}
                </p>
              )}

              {isWinnerCuisine && isHost && (
                <div className="pill-tabs" role="group" aria-label="Travel mode">
                  {TRAVEL_MODE_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`pill-tab${travelMode === option.id ? ' pill-tab-active' : ''}`}
                      aria-pressed={travelMode === option.id}
                      disabled={radiusBusy || showingMore}
                      onClick={() => handleSelectTravelMode(option.id)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}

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
                      userLocation={myLocation}
                      travelMode={travelMode}
                      groupMode
                    />
                  </li>
                ))}
              </ol>
              {sortedRestaurants.length > TOP_COUNT && (
                <button type="button" className="btn-text" onClick={() => setShowAll(!showAll)}>
                  {showAll ? 'Show top 3' : `See all ${sortedRestaurants.length} places`}
                </button>
              )}

              {isWinnerCuisine && isHost && nextRadiusTier && (
                <button
                  type="button"
                  className="btn-link show-more-link"
                  onClick={handleShowMore}
                  disabled={showingMore || radiusBusy}
                >
                  {showingMore ? 'Finding more…' : `Show more (up to ${nextRadiusTier} mi)`}
                </button>
              )}

              <div className="bottom-bar">
                <DirectionsButton restaurant={selectedRestaurant} origin={myLocation} travelMode={travelMode} />
                <DeliveryLink cuisine={cuisine} onOpen={() => setActiveTab('delivery')} />
              </div>
            </>
          )}
        </>
      )}

      {activeTab === 'delivery' && activeRow && restaurants.length > 0 && (
        <>
          {deliveryRestaurants.length === 0 ? (
            <p className="restaurant-status">No {cuisine.name} restaurants nearby offer delivery right now.</p>
          ) : (
            <ol className="restaurant-list">
              {deliveryRestaurants.map((r, index) => (
                <li key={r.id}>
                  <DeliveryRestaurantCard restaurant={r} index={index} />
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </>
  )
}

export default GroupRestaurantResults
