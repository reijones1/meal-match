import { useEffect, useMemo, useRef, useState } from 'react'
import RestaurantCard from './RestaurantCard'
import DeliveryRestaurantCard from './DeliveryRestaurantCard'
import RestaurantMap from './RestaurantMap'
import RestaurantMapModal from './RestaurantMapModal'
import AdjustSearchAreaPanel from './AdjustSearchAreaPanel'
import {
  fetchGroup,
  fetchGroupMembers,
  fetchGroupMembersWithLocations,
  setGroupRadiusMiles,
  setGroupSearchMode,
  setGroupTravelMode,
} from '../lib/groups'
import { getCurrentPosition } from '../lib/geolocation'
import {
  computeGroupRestaurantResults,
  expandGroupRestaurantResults,
  fetchGroupRestaurantResults,
  previewGroupRestaurantResults,
} from '../lib/groupRestaurantResults'
import { sortByBest, sortByCheapest, sortByClosest } from '../lib/ranking'
import { supabase } from '../lib/supabase'
import { DELIVERY_ENABLED } from '../lib/features'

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

const RESULTS_TABS = [
  { id: 'restaurants', label: 'Restaurants' },
  { id: 'delivery', label: 'Delivery', comingSoon: !DELIVERY_ENABLED },
]

// Explicitly three tiers here, not solo mode's four ([1, 3, 5, 10]) — the group "show more"
// flow steps 1 -> 5 -> 10, skipping a 3 mi tier entirely, per how this was asked for.
const RADIUS_OPTIONS_MILES = [1, 5, 10]
const DEFAULT_RADIUS_MILES = 5

function searchAreaLabel(groupRow, members) {
  if (!groupRow) return null
  if (groupRow.search_mode === 'anchor') {
    const anchor = members.find((m) => m.id === groupRow.search_anchor_member_id)
    const name = anchor?.display_name ?? groupRow.search_label
    return name ? `Searching from ${name}'s location` : null
  }
  if (groupRow.search_mode === 'manual' && groupRow.search_label) {
    return `Showing results near ${groupRow.search_label}`
  }
  if (groupRow.search_mode === 'visual') {
    return 'Showing results near a custom point on the map'
  }
  return null
}

function GroupRestaurantResults({ group, isHost, cuisine, sessionWinnerName }) {
  const [groupRow, setGroupRow] = useState(null)
  const [members, setMembers] = useState([])
  const [resultRow, setResultRow] = useState(null)
  const [loading, setLoading] = useState(true)
  const [computeError, setComputeError] = useState('')
  const [myLocation, setMyLocation] = useState(null)

  // "Also in the running" lets anyone browse a runner-up cuisine without it being the
  // session's actual, locked-in winner — resultRow (above) stays dedicated to that winner
  // (shared/synced for everyone) while a preview like this is fetched fresh, per-device, and
  // never written anywhere. See previewGroupRestaurantResults for why that split exists.
  const isWinnerCuisine = cuisine.name === sessionWinnerName
  const [previewRow, setPreviewRow] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const previewRequestRef = useRef(0)

  // Purely local/per-device — each participant can look at either tab without it affecting
  // what anyone else sees, unlike everything else on this screen (search area, radius, travel
  // mode), which is genuinely shared state.
  const [activeTab, setActiveTab] = useState('restaurants')
  const [indicatorStyle, setIndicatorStyle] = useState(null)
  const tabRefs = useRef({})
  const [sortMode, setSortMode] = useState('best')
  const [activeId, setActiveId] = useState(null)
  const [mapExpanded, setMapExpanded] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState('')

  const [radiusBusy, setRadiusBusy] = useState(false)
  const [showingMore, setShowingMore] = useState(false)

  const sharedCenter = resultRow?.search_center ?? null
  const hostComputedRef = useRef(false)
  const resultRowIdRef = useRef(null)

  useEffect(() => {
    resultRowIdRef.current = resultRow?.id ?? null
  }, [resultRow])

  // Measures the active tab's actual rendered position/width so the underline can sit exactly
  // beneath whichever label is active and slide precisely between them — "Restaurants" and
  // "Delivery" aren't the same width, so a fixed 50/50 split wouldn't line up correctly.
  useEffect(() => {
    function updateIndicator() {
      const el = tabRefs.current[activeTab]
      if (el) setIndicatorStyle({ left: el.offsetLeft, width: el.offsetWidth })
    }
    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [activeTab])

  // Shares this device's own location for its own Directions/View-on-Maps buttons — separate
  // from the group's shared search center, since those two actions are personal to whoever
  // taps them, not a group decision.
  useEffect(() => {
    getCurrentPosition()
      .then(setMyLocation)
      .catch(() => {
        // No fallback needed here — the per-card buttons just omit an origin, and Google
        // Maps falls back to the device's own location when the link opens.
      })
  }, [])

  useEffect(() => {
    let cancelled = false
    // Runs again if this person becomes host, because that's when they need locations. Going
    // back to loading stops the host search below from starting without them.
    setLoading(true)
    const loadMembers = isHost ? fetchGroupMembersWithLocations : fetchGroupMembers
    Promise.all([fetchGroup(group.id), loadMembers(group.id), fetchGroupRestaurantResults(group.id)])
      .then(([groupData, memberData, resultData]) => {
        if (cancelled) return
        setGroupRow(groupData)
        setMembers(memberData)
        setResultRow(resultData)
      })
      .catch((err) => console.error('Could not load group restaurant results:', err))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [group.id, isHost])

  // The search area/travel mode/radius are all session-wide — everyone needs to see the same
  // change the moment anyone applies one.
  useEffect(() => {
    const channel = supabase
      .channel(`groups_search_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] groups UPDATE received (search area):', payload.new)
          setGroupRow(payload.new)
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] groups (search area) subscription status:', status, err ?? '')
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id])

  // The shared restaurant list itself. A DELETE clears it back to null so everyone shows
  // "finding restaurants" again until the host's next compute writes a fresh row. An UPDATE
  // (fired by an expand/"show more") replaces it in place, no "finding restaurants" flash.
  //
  // DELETE events can't be filtered by group, so one arrives whenever *any* group starts a new
  // round. Comparing the row id is what stops another group's delete from wiping this list and
  // re-running a paid search here.
  useEffect(() => {
    const channel = supabase
      .channel(`group_restaurant_results_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_restaurant_results', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] group_restaurant_results INSERT received:', payload.new)
          setResultRow(payload.new)
          hostComputedRef.current = false
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'group_restaurant_results', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] group_restaurant_results UPDATE received:', payload.new)
          setResultRow(payload.new)
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'group_restaurant_results' },
        (payload) => {
          if (payload.old?.id !== resultRowIdRef.current) return
          console.log('[realtime] group_restaurant_results DELETE received')
          setResultRow(null)
          hostComputedRef.current = false
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] group_restaurant_results subscription status:', status, err ?? '')
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id])

  // Only the host computes the shared list — everyone else only ever renders resultRow. This
  // is always keyed on sessionWinnerName, never the currently-*displayed* cuisine — resultRow
  // represents the group's one actual winner regardless of who's previewing what runner-up.
  useEffect(() => {
    if (!isHost || loading || resultRow || !groupRow || hostComputedRef.current) return
    hostComputedRef.current = true

    computeGroupRestaurantResults(group.id, {
      cuisineName: sessionWinnerName,
      groupRow,
      members,
      travelMode: groupRow.travel_mode ?? 'WALKING',
      radiusMiles: groupRow.radius_miles ?? DEFAULT_RADIUS_MILES,
    })
      .then(setResultRow)
      .catch((err) => {
        setComputeError(err.message || 'Could not find restaurants for the group. Please try again.')
        hostComputedRef.current = false
      })
  }, [isHost, loading, resultRow, groupRow, members, group.id, sessionWinnerName])

  // Previewing a runner-up ("also in the running"): fetched fresh per-device, never written to
  // the shared row. previewRequestRef guards against a stale response landing after the user
  // has already tapped to a different chip (or back to the winner) before this one resolved.
  useEffect(() => {
    if (isWinnerCuisine || !groupRow) return
    if (!isHost && !sharedCenter) return // Waits for the shared row, which has the search center.
    const requestId = ++previewRequestRef.current
    setPreviewRow(null)
    setPreviewError('')
    setPreviewLoading(true)

    previewGroupRestaurantResults(group.id, {
      cuisineName: cuisine.name,
      groupRow,
      members,
      travelMode: groupRow.travel_mode ?? 'WALKING',
      radiusMiles: groupRow.radius_miles ?? DEFAULT_RADIUS_MILES,
      fallbackCenter: isHost ? null : sharedCenter,
    })
      .then((row) => {
        if (previewRequestRef.current !== requestId) return
        setPreviewRow(row)
      })
      .catch((err) => {
        if (previewRequestRef.current !== requestId) return
        setPreviewError(err.message || `Could not find restaurants for ${cuisine.name}. Please try again.`)
      })
      .finally(() => {
        if (previewRequestRef.current === requestId) setPreviewLoading(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWinnerCuisine, cuisine.name, groupRow, members, group.id, isHost, sharedCenter?.lat, sharedCenter?.lng])

  // Recomputes and writes the shared row directly, using explicitly-passed settings rather
  // than reading them back off `groupRow` state. `groupRow` only updates once this client's
  // own realtime broadcast for the settings write round-trips back — which can arrive *after*
  // this function already needs to compute, so trusting it here would risk computing with the
  // stale (pre-change) setting. Passing the just-written values in directly avoids that race.
  async function replaceResults({ groupRowOverride, travelModeOverride, radiusOverride }) {
    const updated = await computeGroupRestaurantResults(group.id, {
      cuisineName: sessionWinnerName,
      groupRow: groupRowOverride ?? groupRow,
      members,
      travelMode: travelModeOverride ?? travelMode,
      radiusMiles: radiusOverride ?? currentRadius,
    })
    setResultRow(updated)
  }

  // Fresh locations each time, so anyone whose GPS was slow still shows up under "Anchor to a
  // person". Locations aren't sent over Realtime, so the host can't hear about them otherwise.
  function handleOpenPanel() {
    setPanelOpen(true)
    fetchGroupMembersWithLocations(group.id)
      .then(setMembers)
      .catch((err) => console.error('Could not refresh member locations:', err))
  }

  async function handleApplySearchArea(choice) {
    setApplying(true)
    setApplyError('')
    try {
      await setGroupSearchMode(group.id, choice)
      const updatedGroupRow = {
        ...groupRow,
        search_mode: choice.mode,
        search_lat: choice.lat ?? null,
        search_lng: choice.lng ?? null,
        search_label: choice.label ?? null,
        search_anchor_member_id: choice.anchorMemberId ?? null,
      }
      // The Realtime update would do this too, but showing "In use" and the "Searching from"
      // label shouldn't depend on it arriving, or on the restaurant search below succeeding.
      setGroupRow(updatedGroupRow)
      await replaceResults({ groupRowOverride: updatedGroupRow })
      setPanelOpen(false)
    } catch (err) {
      setApplyError(err.message || 'Could not update the search area. Please try again.')
    } finally {
      setApplying(false)
    }
  }

  const travelMode = groupRow?.travel_mode ?? 'WALKING'
  const currentRadius = resultRow?.radius_miles ?? groupRow?.radius_miles ?? DEFAULT_RADIUS_MILES
  const nextRadiusTier = RADIUS_OPTIONS_MILES.find((r) => r > currentRadius)

  async function handleSelectTravelMode(mode) {
    if (!isHost || mode === travelMode || radiusBusy || showingMore) return
    setComputeError('')
    try {
      await setGroupTravelMode(group.id, mode)
      // Travel mode changes both the individual and group-ranking Distance Matrix results —
      // there's no way to patch that in place, so this always replaces, never appends.
      await replaceResults({ travelModeOverride: mode })
    } catch (err) {
      setComputeError(err.message || 'Could not update travel mode. Please try again.')
    }
  }

  async function handleSelectRadius(newRadius) {
    if (!isHost || newRadius === currentRadius || radiusBusy || showingMore) return
    setRadiusBusy(true)
    setComputeError('')
    try {
      await setGroupRadiusMiles(group.id, newRadius)
      if (newRadius > currentRadius && resultRow) {
        const updated = await expandGroupRestaurantResults(group.id, {
          cuisineName: sessionWinnerName,
          groupRow,
          members,
          travelMode,
          radiusMiles: newRadius,
          existingResultRow: resultRow,
        })
        setResultRow(updated)
      } else {
        // Shrinking (or no existing result yet): start over at the smaller radius.
        await replaceResults({ radiusOverride: newRadius })
      }
    } catch (err) {
      setComputeError(err.message || 'Could not update the search radius. Please try again.')
    } finally {
      setRadiusBusy(false)
    }
  }

  async function handleShowMore() {
    if (!isHost || !nextRadiusTier || showingMore || radiusBusy) return
    setShowingMore(true)
    setComputeError('')
    try {
      await setGroupRadiusMiles(group.id, nextRadiusTier)
      const updated = await expandGroupRestaurantResults(group.id, {
        cuisineName: sessionWinnerName,
        groupRow,
        members,
        travelMode,
        radiusMiles: nextRadiusTier,
        existingResultRow: resultRow,
      })
      setResultRow(updated)
    } catch (err) {
      setComputeError(err.message || 'Could not find more restaurants. Please try again.')
    } finally {
      setShowingMore(false)
    }
  }

  // resultRow when looking at the actual winner (shared/synced), previewRow when browsing a
  // runner-up (local/per-device) — everything below renders from whichever is relevant.
  const activeRow = isWinnerCuisine ? resultRow : previewRow
  const restaurants = activeRow?.restaurants ?? []
  const metricKey = 'avgMinutes'
  const sortedRestaurants = useMemo(() => {
    if (sortMode === 'cheapest') return sortByCheapest(restaurants)
    if (sortMode === 'closest') return sortByClosest(restaurants, metricKey)
    return sortByBest(restaurants)
  }, [restaurants, sortMode])
  // Filtered straight from the same shared candidate set the Restaurants tab uses — no
  // separate search, per how the delivery flag is fetched once alongside everything else in
  // computeGroupRestaurantResults/expandGroupRestaurantResults.
  const deliveryRestaurants = useMemo(() => restaurants.filter((r) => r.delivery === true), [restaurants])

  const areaLabel = searchAreaLabel(groupRow, members)
  const mapCenter = activeRow?.search_center ?? myLocation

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
