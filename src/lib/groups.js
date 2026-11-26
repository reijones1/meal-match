import { ensureSession, getAccessToken, supabase } from './supabase'
import { clearGroupTally } from './groupTallies'
import { clearGroupSwipes } from './swipes'
import { clearGroupRestaurantResults } from './groupRestaurantResults'
import { roundPoint } from './distance'

export const DEFAULT_RADIUS_MILES = 5

// `user_id` is left out on purpose: other members have no need for it.
const MEMBER_COLUMNS = 'id, group_id, display_name, is_host, created_at'

const FRIENDLY_ERRORS = {
  GROUP_NOT_FOUND: 'No group found with that code. Double-check it and try again.',
  GROUP_ALREADY_STARTED: 'This group already started — ask them to start a new session.',
  INVALID_NAME: 'Please enter a name of up to 40 characters.',
  NO_ROOM_CODE: 'Could not generate a unique room code. Please try again.',
  TOO_MANY_GROUPS: "You're already in several groups. Leave one of them first, then try again.",
  GROUP_FULL: 'This group is full. Ask the host to start a new one.',
}

function friendlyError(error) {
  console.error('Group request failed:', error.code, error.message, error.hint ?? '')
  return new Error(FRIENDLY_ERRORS[error.message] ?? 'Something went wrong. Please try again.')
}

// Creating and joining go through database functions because a non-member can't read groups,
// and because the server, not the browser, must decide who's host and whether a code is valid.
export async function createGroup(displayName) {
  await ensureSession()
  const { data, error } = await supabase.rpc('create_group', { p_display_name: displayName }).single()
  if (error) throw friendlyError(error)
  return { group: { id: data.group_id, room_code: data.room_code }, memberId: data.member_id, isHost: true }
}

export async function joinGroupByCode(roomCode, displayName) {
  await ensureSession()
  const { data, error } = await supabase
    .rpc('join_group', { p_room_code: roomCode, p_display_name: displayName })
    .single()
  if (error) throw friendlyError(error)
  return { group: { id: data.group_id, room_code: data.room_code }, memberId: data.member_id, isHost: data.is_host }
}

export async function fetchGroupMembers(groupId) {
  const { data, error } = await supabase
    .from('group_members')
    .select(MEMBER_COLUMNS)
    .eq('group_id', groupId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return data
}

// Host only. The access rules return just the caller's own row for anyone else, so this is
// what lets the host run the group search and use "Anchor to a person".
export async function fetchGroupMembersWithLocations(groupId) {
  const [members, locationsResult] = await Promise.all([
    fetchGroupMembers(groupId),
    supabase.from('member_locations').select('member_id, lat, lng').eq('group_id', groupId),
  ])
  if (locationsResult.error) throw locationsResult.error

  const byMember = new Map(locationsResult.data.map((row) => [row.member_id, row]))
  return members.map((m) => ({ ...m, lat: byMember.get(m.id)?.lat ?? null, lng: byMember.get(m.id)?.lng ?? null }))
}

// Where the people in this group are, for the lobby map. The database decides how exact: the
// host gets the ~100 m points, everyone else gets points rounded to about 1 km, and anyone who
// isn't in the group gets nothing. Members who haven't shared a location have no row.
export async function fetchLobbyLocations(groupId) {
  const { data, error } = await supabase.rpc('get_group_member_locations', { p_group_id: groupId })
  if (error) throw error
  return data ?? []
}

// `deckItemNames` is the *exact* set of items the host's buildDeck() already picked —
// storing the resolved names (not just the settings) means every member's client looks
// up the same set instead of each independently re-sampling from the same pool, which
// would give different members different subsets when deckSize is smaller than the pool.
export async function startSwipeSession(groupId, { cardType, deckItemNames, travelMode, deckStage = null }) {
  // Clear anything left over from a previous round before this one begins.
  await clearGroupTally(groupId)
  await clearGroupSwipes(groupId)
  await clearGroupRestaurantResults(groupId)
  const { error } = await supabase
    .from('groups')
    .update({
      started_at: new Date().toISOString(),
      card_type: cardType,
      deck_items: deckItemNames,
      // A genuinely fresh session always gets its own rematch round if it draws —
      // this only stays true across the one rematch round started below.
      is_rematch: false,
      // 'moods' when this is step 1 of the two-step round (deck_items then holds mood titles);
      // null for a single-deck round such as dishes. Step 2 is written by startCuisineStage.
      deck_stage: deckStage,
      kept_moods: null,
      nearby_filtered: null,
      // Locks the join screen out from this point on — see resetGroupRound, which is
      // what reopens it once the group is back in the lobby for another round.
      round_started: true,
      // A brand new game starts back at the default (GPS + travel-time midpoint) search
      // area — a manual/anchor/visual override from a previous round shouldn't quietly
      // carry over to a cuisine nobody's picked yet.
      search_mode: 'default',
      search_lat: null,
      search_lng: null,
      search_label: null,
      search_anchor_member_id: null,
      // Same reasoning as the search area reset above — a fresh game starts back at the
      // default radius/travel mode rather than quietly inheriting a previous round's pick.
      // LAB ONLY: `travelMode` is the mode picked on Home in design 4, when there is one.
      travel_mode: travelMode ?? 'WALKING',
      radius_miles: DEFAULT_RADIUS_MILES,
    })
    .eq('id', groupId)
  if (error) throw error
}

// Reopens the join screen for a group that's back in the lobby between rounds (e.g.
// "Play again") — round_started otherwise stays true forever once a session's first round
// begins, which is exactly what should block joins *during* a round, just not before one.
// Host only: the access rules ignore this from anyone else.
export async function resetGroupRound(groupId) {
  const { error } = await supabase.from('groups').update({ round_started: false, started_at: null }).eq('id', groupId)
  if (error) throw error
}

// Same as startSwipeSession, but for the single "break the tie" round offered after a
// draw — deckItemNames here is just the tied candidates. Marking is_rematch means that if
// *this* round also fails to produce a majority, GroupResultsScreen won't offer another one.
export async function startRematchSession(groupId, { cardType, deckItemNames }) {
  await clearGroupTally(groupId)
  await clearGroupSwipes(groupId)
  await clearGroupRestaurantResults(groupId)
  const { error } = await supabase
    .from('groups')
    .update({
      started_at: new Date().toISOString(),
      card_type: cardType,
      deck_items: deckItemNames,
      is_rematch: true,
      round_started: true,
    })
    .eq('id', groupId)
  if (error) throw error
}

// Step 2 of a round: the host's app has counted the mood votes and picked the cuisines. Mood votes
// are cleared with the rest (only step 2's votes are ever counted), and bumping started_at is what
// tells everyone's swipe screen to load the new deck, the same way a rematch does.
export async function startCuisineStage(groupId, { deckItemNames, keptMoods, nearbyFiltered }) {
  await clearGroupTally(groupId)
  await clearGroupSwipes(groupId)
  await clearGroupRestaurantResults(groupId)
  const { error } = await supabase
    .from('groups')
    .update({
      started_at: new Date().toISOString(),
      card_type: 'cuisines',
      deck_items: deckItemNames,
      deck_stage: 'cuisines',
      kept_moods: keptMoods,
      nearby_filtered: nearbyFiltered,
      is_rematch: false,
      round_started: true,
    })
    .eq('id', groupId)
  if (error) throw error
}

export async function fetchGroup(groupId) {
  const { data, error } = await supabase.from('groups').select().eq('id', groupId).maybeSingle()
  if (error) throw error
  return data
}

export async function leaveGroup(memberId) {
  const { error } = await supabase.from('group_members').delete().eq('id', memberId)
  if (error) throw error
}

// Saves this device's location for the group search, rounded to about 100 m — best-effort,
// called once per round from GroupSwipeScreen alongside swiping, the same "just send it, don't
// block on it" pattern recordSwipe already uses. Only this member and the host can read it.
export async function updateMemberLocation(memberId, groupId, coords) {
  const { lat, lng } = roundPoint(coords)
  const { error } = await supabase
    .from('member_locations')
    .upsert({ member_id: memberId, group_id: groupId, lat, lng }, { onConflict: 'member_id' })
  if (error) throw error
}

// The session-wide search area override chosen from the "Adjust search area" panel.
// `mode` is 'default' | 'manual' | 'anchor' | 'visual'; the other fields are only meaningful
// for the modes that need them (manual/visual carry lat/lng+label, anchor carries a member
// id) — callers just pass null for whichever don't apply to the mode being set.
export async function setGroupSearchMode(groupId, { mode, lat = null, lng = null, label = null, anchorMemberId = null }) {
  const point = lat != null && lng != null ? roundPoint({ lat, lng }) : { lat: null, lng: null }
  const { error } = await supabase
    .from('groups')
    .update({
      search_mode: mode,
      search_lat: point.lat,
      search_lng: point.lng,
      search_label: label,
      search_anchor_member_id: anchorMemberId,
    })
    .eq('id', groupId)
  if (error) throw error
}

// Travel mode and search radius are session-wide too — the group's restaurant ranking is
// computed once and shared, so whoever picks Walking or widens the radius needs everyone
// else's view to update the same way, not just their own.
export async function setGroupTravelMode(groupId, travelMode) {
  const { error } = await supabase.from('groups').update({ travel_mode: travelMode }).eq('id', groupId)
  if (error) throw error
}

export async function setGroupRadiusMiles(groupId, radiusMiles) {
  const { error } = await supabase.from('groups').update({ radius_miles: radiusMiles }).eq('id', groupId)
  if (error) throw error
}

// Best-effort cleanup for tab close / navigation away. Fired from a `pagehide` handler,
// where there's no time to await a normal request — `keepalive` lets the browser finish
// sending it after the page has started unloading. supabase-js's query builder doesn't
// expose fetch options like `keepalive`, so this hits the REST endpoint directly instead.
// It sends the user's own token, because the access rules only let you remove yourself.
export function leaveGroupBeacon(memberId) {
  const accessToken = getAccessToken()
  if (!accessToken) return

  fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/group_members?id=eq.${memberId}`, {
    method: 'DELETE',
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
    keepalive: true,
  }).catch(() => {
    // Nothing to do if this fails — the tab is closing regardless.
  })
}
