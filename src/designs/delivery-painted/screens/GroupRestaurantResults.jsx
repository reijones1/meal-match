import RestaurantMap from '../../../core/components/RestaurantMap'
import RestaurantMapModal from '../../../core/components/RestaurantMapModal'
import {
  RADIUS_OPTIONS_MILES,
  RESULTS_TABS,
  SORT_OPTIONS,
} from '../../../core/hooks/useGroupRestaurants'
import RestaurantCard from './RestaurantCard'
import DeliveryRestaurantCard from './DeliveryRestaurantCard'
import AdjustSearchAreaPanel from './AdjustSearchAreaPanel'
import DirectionsButton from './DirectionsButton'
import { ResultsLoading } from './Loading'
import MapHero from './MapHero'
import PlaceVote from './PlaceVote'
import DeliveryLink from './DeliveryLink'
import { DELIVERY_ENABLED } from '../../../lib/features'

function GroupRestaurantResults({
  cuisine,
  isHost,
  groupRow,
  members,
  loading,
  computeError,
  canRetrySearch,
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
  order,
  canOrder,
  ordering,
  orderError,
  travelMode,
  currentRadius,
  nextRadiusTier,
  activeRow,
  restaurants,
  sortedRestaurants,
  vote,
  placeVote,
  mapRestaurants,
  deliveryRestaurants,
  areaLabel,
  mapCenter,
  searching,
  selectedRestaurant,
  handleRetrySearch,
  handleOpenPanel,
  handleApplySearchArea,
  handleSelectRadius,
  handleSelectOrder,
  handleShowMore,
}) {
  const loadingHeadline = isWinnerCuisine
    ? `Everyone's voted. Finding ${cuisine.name} near your group…`
    : `Finding ${cuisine.name} near your group…`

  if (loading || !groupRow) {
    return <ResultsLoading headline={loadingHeadline} />
  }

  return (
    <>
      {/* Restaurants / Delivery tabs: only while delivery is switched on (lib/features.js). */}
      {DELIVERY_ENABLED && (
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
      )}

      {!vote && placeVote?.vote && (
        <button type="button" className="btn-text" onClick={placeVote.handleBack}>
          Back to {placeVote.vote.chosen?.name ?? 'the vote'}
        </button>
      )}

      {/* Search area and radius are session-wide settings tied to the group's actual
          winner — previewing a runner-up shows that same shared search from a fixed snapshot
          of the current settings, without exposing controls that would otherwise look like
          they're adjusting the *session's* search when they're really just about to switch
          back to the winner anyway. */}
      {isWinnerCuisine && !vote && (
        <>
          <div className="adjust-search-row">
            <p className="radius-label">
              {areaLabel ?? 'Near your group'} · within {currentRadius} mi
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
              radius={{
                options: RADIUS_OPTIONS_MILES,
                current: currentRadius,
                busy: radiusBusy || showingMore,
                onSelect: handleSelectRadius,
              }}
            />
          )}
        </>
      )}

      {!isWinnerCuisine && areaLabel && <p className="radius-label">{areaLabel}</p>}

      {isWinnerCuisine
        ? computeError && !vote && <p className="restaurant-status restaurant-error" role="alert">{computeError}</p>
        : previewError && <p className="restaurant-status restaurant-error" role="alert">{previewError}</p>}

      {canRetrySearch && (
        <button type="button" className="btn btn-primary" onClick={handleRetrySearch}>
          Try again
        </button>
      )}

      {searching && <ResultsLoading headline={loadingHeadline} />}

      {activeRow && restaurants.length === 0 && (
        <p className="restaurant-status">No {cuisine.name} restaurants found for the group. Try adjusting the search area.</p>
      )}

      {activeTab === 'restaurants' && (
        <>
          {/* The same map all the way from the vote to the list: Google charges for each new one. */}
          {mapRestaurants.length > 0 && mapCenter && (
            <MapHero>
              <RestaurantMap
                variant="preview"
                userLocation={mapCenter}
                restaurants={mapRestaurants}
                activeId={activeId}
                onMarkerClick={setActiveId}
                muted={!isWinnerCuisine}
                shortlist={Boolean(vote)}
                onExpandRequest={() => setMapExpanded(true)}
              />
            </MapHero>
          )}

          {mapExpanded && mapCenter && (
            <RestaurantMapModal
              userLocation={mapCenter}
              restaurants={mapRestaurants}
              activeId={activeId}
              onSelect={setActiveId}
              muted={!isWinnerCuisine}
              shortlist={Boolean(vote)}
              travelMode={travelMode}
              groupMode
              onClose={() => setMapExpanded(false)}
            />
          )}

          {vote && (
            <PlaceVote
              {...placeVote}
              listLength={restaurants.length}
              travelMode={travelMode}
              origin={myLocation}
              isHost={isHost}
              order={order}
              canOrder={canOrder}
              ordering={ordering}
              orderError={orderError}
              handleSelectOrder={handleSelectOrder}
            />
          )}

          {activeRow && restaurants.length > 0 && !vote && (
            <>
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
                {sortedRestaurants.map((r, index) => (
                  <li key={r.id}>
                    <RestaurantCard
                      restaurant={r}
                      index={index}
                      active={r.id === activeId}
                      onSelect={setActiveId}
                      userLocation={myLocation}
                      origin={myLocation}
                      travelMode={travelMode}
                      groupMode
                    />
                  </li>
                ))}
              </ol>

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
                <DirectionsButton restaurant={selectedRestaurant} origin={myLocation} travelMode={travelMode} named />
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
