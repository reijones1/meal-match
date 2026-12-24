import { useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchGroup,
  fetchGroupMembers,
  fetchGroupMembersWithLocations,
  setGroupRadiusMiles,
  setGroupSearchMode,
  setGroupTravelMode,
} from '../../lib/groups'
import { getCurrentPosition } from '../../lib/geolocation'
import {
  computeGroupRestaurantResults,
  expandGroupRestaurantResults,
  fetchGroupRestaurantResults,
  previewGroupRestaurantResults,
  reorderGroupRestaurantResults,
} from '../../lib/groupRestaurantResults'
import { unlessSame } from '../../lib/catchUp'
import { friendlyMessage } from '../../lib/friendlyMessage'
import { canOrderByPrice, orderOf, sortByBest, sortByCheapest, sortByClosest } from '../../lib/ranking'
import { supabase } from '../../lib/supabase'
import { DELIVERY_ENABLED } from '../../lib/features'
import { useCatchUp, WAITING_MS } from './useCatchUp'
import { useQuietPeople } from './useQuietPeople'

export const SORT_OPTIONS = [
  { id: 'best', label: 'Best' },
  { id: 'cheapest', label: 'Cheapest' },
  { id: 'closest', label: 'Closest' },
]

export const TRAVEL_MODE_OPTIONS = [
  { id: 'WALKING', label: 'Walk' },
  { id: 'TRANSIT', label: 'Transit' },
  { id: 'DRIVING', label: 'Drive' },
]

export const RESULTS_TABS = [
  { id: 'restaurants', label: 'Restaurants' },
  { id: 'delivery', label: 'Delivery', comingSoon: !DELIVERY_ENABLED },
]

// Explicitly three tiers here, not solo mode's four ([1, 3, 5, 10]) — the group "show more"
// flow steps 1 -> 5 -> 10, skipping a 3 mi tier entirely, per how this was asked for.
export const RADIUS_OPTIONS_MILES = [1, 5, 10]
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

// `placeVote` (see usePlaceVote): only from designs that have the vote on a restaurant.
export function useGroupRestaurants({ group, isHost, cuisine, sessionWinnerName, placeVote }) {
  const [groupRow, setGroupRow] = useState(null)
  const [members, setMembers] = useState([])
  const [resultRow, setResultRow] = useState(null)
  const [loading, setLoading] = useState(true)
  const [retries, setRetries] = useState(0)
  const [hostError, setComputeError] = useState('')
  // Only the host's app searches. If this person isn't host any more, the new host's list is what counts.
  const computeError = isHost ? hostError : ''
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
  const [chosenSort, setSortMode] = useState(null) // null until they tap one: the list is in the group's order
  const [activeId, setActiveId] = useState(null)
  const [mapExpanded, setMapExpanded] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState('')

  const [radiusBusy, setRadiusBusy] = useState(false)
  const [showingMore, setShowingMore] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [orderError, setOrderError] = useState('')

  const sharedCenter = resultRow?.search_center ?? null
  const hostComputedRef = useRef(false)
  const resultRowRef = useRef(null)

  useEffect(() => {
    resultRowRef.current = resultRow
    if (resultRow) setComputeError('') // whatever failed before, there's a list now
  }, [resultRow])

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

  function readGroup() {
    const loadMembers = isHost ? fetchGroupMembersWithLocations : fetchGroupMembers
    return Promise.all([fetchGroup(group.id), loadMembers(group.id), fetchGroupRestaurantResults(group.id)])
  }

  useEffect(() => {
    let cancelled = false
    // Runs again if this person becomes host, because that's when they need locations, and on "Try
    // again". Going back to loading stops the host search below from starting without them.
    setLoading(true)
    readGroup()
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id, isHost, retries])

  // Reads what the live updates below would have said, in case any were missed: without it, someone
  // whose phone was locked when the list was saved would be left looking at "Finding…". It only reads
  // the database. It never searches Google, and never clears a list that's already on screen (which
  // would make the host's app search again).
  const waitingForList = cuisine.name === sessionWinnerName && !resultRow && !computeError

  // For "Try again": the host's search failed, and nothing will search again by itself. Left out when there's
  // nowhere to search from, because that message already says what to do.
  const hasSearchCenter = groupRow?.search_lat != null || members.some((m) => m.lat != null)
  const canRetrySearch = isWinnerCuisine && !resultRow && Boolean(computeError) && hasSearchCenter

  const catchUp = useCatchUp(
    async (signal) => {
      if (loading) return // the first read is still on its way
      const before = resultRowRef.current
      const [groupData, memberData, resultData] = await readGroup()
      if (signal.aborted) return
      if (groupData) setGroupRow(unlessSame(groupData))
      setMembers(unlessSame(memberData))
      if (resultData && resultRowRef.current === before) setResultRow(unlessSame(resultData))
    },
    { everyMs: waitingForList ? WAITING_MS : null },
  )
  useQuietPeople({ groupId: group.id, waitingForHost: !isHost && !loading && waitingForList }) // only the host's app searches

  // The best places on each new list go to a vote. The first list stays hidden until this phone knows about it,
  // or the whole list would show for a moment before the vote does.
  const [voteChecked, setVoteChecked] = useState(false)
  const askAboutVote = placeVote?.ask
  useEffect(() => {
    if (!resultRow || !askAboutVote) return undefined
    let cancelled = false
    askAboutVote().then(() => {
      if (!cancelled) setVoteChecked(true)
    })
    return () => {
      cancelled = true
    }
  }, [resultRow, askAboutVote])

  // A new vote, or the answer to one, isn't left hidden behind something open on top of the screen.
  const voteStage = placeVote?.stage
  useEffect(() => {
    setMapExpanded(false)
    setPanelOpen(false)
  }, [voteStage])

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
        if (status === 'SUBSCRIBED') catchUp()
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, catchUp])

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
          if (!resultRowRef.current || payload.old?.id !== resultRowRef.current.id) return
          console.log('[realtime] group_restaurant_results DELETE received')
          setResultRow(null)
          hostComputedRef.current = false
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] group_restaurant_results subscription status:', status, err ?? '')
        if (status === 'SUBSCRIBED') catchUp()
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, catchUp])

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
        setComputeError(friendlyMessage(err, 'Could not find restaurants for the group. Please try again.'))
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
        setPreviewError(friendlyMessage(err, `Could not find restaurants for ${cuisine.name}. Please try again.`))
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
      order,
    })
    setResultRow(updated)
  }

  // Loads this screen afresh, which searches if there's still no list. One tap is at most one search, because
  // Google charges for each.
  function handleRetrySearch() {
    setComputeError('')
    setRetries((n) => n + 1)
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
      setApplyError(friendlyMessage(err, 'Could not update the search area. Please try again.'))
    } finally {
      setApplying(false)
    }
  }

  const travelMode = groupRow?.travel_mode ?? 'WALKING'
  const currentRadius = resultRow?.radius_miles ?? groupRow?.radius_miles ?? DEFAULT_RADIUS_MILES
  const order = orderOf(resultRow?.restaurants)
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
      setComputeError(friendlyMessage(err, 'Could not update travel mode. Please try again.'))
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
      setComputeError(friendlyMessage(err, 'Could not update the search radius. Please try again.'))
    } finally {
      setRadiusBusy(false)
    }
  }

  // Best or Cheapest, for the whole group: the first three places on the list are the ones in the vote.
  async function handleSelectOrder(newOrder) {
    if (!isHost || !resultRow || newOrder === order || ordering) return
    setOrdering(true)
    setOrderError('')
    try {
      setResultRow(await reorderGroupRestaurantResults(group.id, resultRow, newOrder))
      setSortMode(null)
    } catch (err) {
      setOrderError(friendlyMessage(err, 'Could not change the places. Please try again.'))
    } finally {
      setOrdering(false)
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
      setComputeError(friendlyMessage(err, 'Could not find more restaurants. Please try again.'))
    } finally {
      setShowingMore(false)
    }
  }

  // resultRow when looking at the actual winner (shared/synced), previewRow when browsing a
  // runner-up (local/per-device) — everything below renders from whichever is relevant.
  const waitingForVote = Boolean(placeVote) && !placeVote.vote && !voteChecked
  const winnerRow = waitingForVote ? null : resultRow
  const activeRow = isWinnerCuisine ? winnerRow : previewRow
  const restaurants = activeRow?.restaurants ?? []
  const metricKey = 'avgMinutes'
  const sortMode = chosenSort ?? orderOf(restaurants)
  const sortedRestaurants = useMemo(() => {
    if (sortMode === 'cheapest') return sortByCheapest(restaurants)
    if (sortMode === 'closest') return sortByClosest(restaurants, metricKey)
    return sortByBest(restaurants)
  }, [restaurants, sortMode])
  // The vote, if that's what's on the screen. The map then has only the places in it, or the one that won. Those
  // stay the same until the vote's next stage, and the map must too: a new view would undo any moving around on it.
  const vote = placeVote?.shown ?? null
  const mapRestaurants = useMemo(() => {
    if (!vote) return sortedRestaurants
    return vote.chosen ? [vote.chosen] : vote.places
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vote ? voteStage : null, sortedRestaurants])
  // Filtered straight from the same shared candidate set the Restaurants tab uses — no
  // separate search, per how the delivery flag is fetched once alongside everything else in
  // computeGroupRestaurantResults/expandGroupRestaurantResults.
  const deliveryRestaurants = useMemo(() => restaurants.filter((r) => r.delivery === true), [restaurants])

  const areaLabel = searchAreaLabel(groupRow, members)
  const mapCenter = activeRow?.search_center ?? myLocation

  const searching = isWinnerCuisine ? !winnerRow && !vote && !computeError : previewLoading
  const selectedRestaurant = sortedRestaurants.find((r) => r.id === activeId) ?? sortedRestaurants[0]

  return {
    groupRow,
    members,
    resultRow,
    loading,
    computeError,
    canRetrySearch,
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
    order,
    canOrder: canOrderByPrice(restaurants),
    ordering,
    orderError,
    travelMode,
    currentRadius,
    nextRadiusTier,
    activeRow,
    restaurants,
    sortedRestaurants,
    vote,
    mapRestaurants,
    deliveryRestaurants,
    areaLabel,
    mapCenter,
    searching,
    selectedRestaurant,
    handleRetrySearch,
    handleOpenPanel,
    handleApplySearchArea,
    handleSelectTravelMode,
    handleSelectRadius,
    handleSelectOrder,
    handleShowMore,
  }
}
