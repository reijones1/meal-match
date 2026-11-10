import { useEffect, useRef, useState } from 'react'
import RestaurantMap from '../../../core/components/RestaurantMap'
import RestaurantMapModal from '../../../core/components/RestaurantMapModal'
import { RADIUS_OPTIONS_MILES, RESULTS_TABS } from '../../../core/hooks/useGroupRestaurants'
import RestaurantCard from './RestaurantCard'
import DeliveryRestaurantCard from './DeliveryRestaurantCard'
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

function GroupRestaurantResults({
  cuisine,
  isHost,
  groupRow,
  members,
  computeError,
  myLocation,
  isWinnerCuisine,
  previewLoading,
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
  handleOpenPanel,
  handleApplySearchArea,
  handleSelectTravelMode,
  handleSelectRadius,
  handleShowMore,
  loading,
  resultRow,
}) {
  // The sliding underline under the Restaurants/Delivery tabs is this design's own UI state:
  // it measures the active tab so the underline sits exactly beneath it.
  const [indicatorStyle, setIndicatorStyle] = useState(null)
  const tabRefs = useRef({})
  useEffect(() => {
    function updateIndicator() {
      const el = tabRefs.current[activeTab]
      if (el) setIndicatorStyle({ left: el.offsetLeft, width: el.offsetWidth })
    }
    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [activeTab])

  if (loading || !groupRow) {
    return <p className="restaurant-status">Loading…</p>
  }

  return (
    <>
      <div className="results-tabbar" role="tablist" aria-label="Results view">
        {RESULTS_TABS.map((tab) => (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[tab.id] = el
            }}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-disabled={tab.comingSoon || undefined}
            className={`results-tabbar-item${activeTab === tab.id ? ' results-tabbar-item-active' : ''}`}
            onClick={() => !tab.comingSoon && setActiveTab(tab.id)}
          >
            {tab.label}
            {tab.comingSoon && <span className="coming-soon">Coming soon</span>}
          </button>
        ))}
        {indicatorStyle && (
          <span
            className="results-tabbar-indicator"
            style={{ left: `${indicatorStyle.left}px`, width: `${indicatorStyle.width}px` }}
          />
        )}
      </div>

      <h3>Nearby {cuisine.name} spots</h3>

      {/* Search area/radius/travel-mode are session-wide settings tied to the group's actual
          winner — previewing a runner-up shows that same shared search from a fixed snapshot
          of the current settings, without exposing controls that would otherwise look like
          they're adjusting the *session's* search when they're really just about to switch
          back to the winner anyway. */}
      {isWinnerCuisine && (
        <>
          <div className="adjust-search-row">
            {areaLabel && <p className="lobby-hint">{areaLabel}</p>}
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

          <div className="radius-control">
            <p className="radius-label">Showing results within {currentRadius} mi</p>
            {isHost && (
              <div className="pill-tabs" role="group" aria-label="Search radius">
                {RADIUS_OPTIONS_MILES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`pill-tab${currentRadius === r ? ' pill-tab-active' : ''}`}
                    disabled={radiusBusy || showingMore}
                    onClick={() => handleSelectRadius(r)}
                  >
                    {r} mi
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {!isWinnerCuisine && areaLabel && <p className="lobby-hint">{areaLabel}</p>}

      {isWinnerCuisine ? (
        <>
          {computeError && <p className="restaurant-status restaurant-error">{computeError}</p>}
          {!resultRow && !computeError && (
            <p className="restaurant-status">Finding restaurants for the group…</p>
          )}
        </>
      ) : (
        <>
          {previewError && <p className="restaurant-status restaurant-error">{previewError}</p>}
          {previewLoading && <p className="restaurant-status">Finding {cuisine.name} restaurants…</p>}
        </>
      )}

      {activeRow && restaurants.length === 0 && (
        <p className="restaurant-status">No {cuisine.name} restaurants found for the group. Try adjusting the search area.</p>
      )}

      {activeTab === 'restaurants' && (
        <>
          {activeRow && restaurants.length > 0 && mapCenter && (
            <RestaurantMap
              variant="preview"
              userLocation={mapCenter}
              restaurants={sortedRestaurants}
              activeId={activeId}
              onMarkerClick={setActiveId}
              cuisineEmoji={cuisine.emoji}
              onExpandRequest={() => setMapExpanded(true)}
            />
          )}

          {mapExpanded && mapCenter && (
            <RestaurantMapModal
              userLocation={mapCenter}
              restaurants={sortedRestaurants}
              activeId={activeId}
              onSelect={setActiveId}
              cuisineEmoji={cuisine.emoji}
              travelMode={travelMode}
              onClose={() => setMapExpanded(false)}
            />
          )}

          {activeRow && restaurants.length > 0 && (
            <>
              {isWinnerCuisine && !isHost && (
                <p className="radius-label">
                  Travel times for {TRAVEL_MODE_OPTIONS.find((option) => option.id === travelMode)?.label.toLowerCase()}
                </p>
              )}

              {isWinnerCuisine && isHost && (
                <div className="pill-tabs" role="group" aria-label="Travel mode">
                  {TRAVEL_MODE_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`pill-tab${travelMode === option.id ? ' pill-tab-active' : ''}`}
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
                      userLocation={myLocation}
                      travelMode={travelMode}
                    />
                  </li>
                ))}
              </ul>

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
            </>
          )}
        </>
      )}

      {activeTab === 'delivery' && activeRow && restaurants.length > 0 && (
        <>
          {deliveryRestaurants.length === 0 ? (
            <p className="restaurant-status">No {cuisine.name} restaurants nearby offer delivery right now.</p>
          ) : (
            <ul className="restaurant-list">
              {deliveryRestaurants.map((r, index) => (
                <li key={r.id}>
                  <DeliveryRestaurantCard restaurant={r} index={index} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}

export default GroupRestaurantResults
