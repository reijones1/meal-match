import { ensureSession, getAccessToken, supabase } from './supabase'
import { clearGroupTally } from './groupTallies'
import { clearGroupSwipes, clearVotesFor } from './swipes'
import { clearGroupRestaurantResults } from './groupRestaurantResults'
import { clearTiebreak } from './tiebreakData'
import { roundPoint } from './distance'
import { ErrorForPeople } from './friendlyMessage'

export const DEFAULT_RADIUS_MILES = 5

// `user_id` is left out on purpose: other members have no need for it.
const MEMBER_COLUMNS = 'id, group_id, display_name, is_host, created_at'

const FRIENDLY_ERRORS = {
  GROUP_NOT_FOUND: 'No group found with that code. Double-check it and try again.',
  GROUP_ALREADY_STARTED: 'This group already started — ask them to start a new session.',
  INVALID_NAME: 'Please enter a name of up to 40 characters.',
  NO_ROOM_CODE: 'Could not generate a unique room code. Please try again.',
  TOO_MANY_GROUPS: "You're already in several groups. Leave one of them first, then try again.",
  TOO_MANY_WRONG_CODES: "That's a lot of wrong codes. Wait an hour, then try again.",
  GROUP_FULL: 'This group is full. Ask the host to start a new one.',
}

// `code` is the database's name for the problem (GROUP_NOT_FOUND ...), for screens with their own wording.
// A problem with no text above is technical, so it's passed on as it is for the screen to word.
function friendlyError(error) {
  const text = FRIENDLY_ERRORS[error.message]
  if (!text) return error
  console.error('Group request failed:', error.code, error.message, error.hint ?? '')
  return Object.assign(new ErrorForPeople(text), { code: error.message })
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
    .maybeSingle()
  if (error) throw friendlyError(error)
  // A wrong code gets no answer, not an error, so that the database can count it. (Before
  // 20261223000005_wrong_codes_limit.sql it was the error GROUP_NOT_FOUND.)
  if (!data) throw friendlyError({ message: 'GROUP_NOT_FOUND' })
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

  return withLocations(members, locationsResult.data)
}

// Everyone in the group, with `lat` and `lng` from fetchLobbyLocations for those who shared a location.
export function withLocations(members, locations) {
  const byMember = new Map(locations.map((row) => [row.member_id, row]))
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
export async function startSwipeSession(groupId, { cardType, deckItemNames, travelMode, deckStage = null, reactionsEnabled = false }) {
  // Clear anything left over from a previous round before this one begins.
  await clearGroupTally(groupId)
  await clearGroupSwipes(groupId)
  await clearGroupRestaurantResults(groupId)
  await clearTiebreak(groupId)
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
      // Whether the Craving and Not tonight buttons are offered (a host setting).
      reactions_enabled: reactionsEnabled,
      kept_moods: null,
      nearby_filtered: null,
      // Locks the join screen out from this point on — see resetGroupRound, which is
      // what reopens it once the group is back in the lobby for another round.
      round_started: true,
      // A brand new game starts back at the default (near the host) search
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

// Step 2 of a round: the host's app has counted the mood votes and picked the cuisines. Bumping
// started_at is what tells everyone's swipe screen to load the new deck, the same way a rematch does.
// The mood votes (for `moodNames`) are cleared last: if saving the new deck fails, they are still
// there to be counted again. Any left behind do no harm, because only votes for cards on the current
// deck are ever counted.
export async function startCuisineStage(groupId, { deckItemNames, keptMoods, nearbyFiltered, moodNames }) {
  await clearGroupTally(groupId)
  await clearGroupRestaurantResults(groupId)
  await clearTiebreak(groupId)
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
  await clearVotesFor(groupId, moodNames).catch((err) => console.warn('Could not clear the mood votes:', err))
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

// Whether the database has the two functions from 20261222000001_refresh_and_return.sql. Taken to be
// true until a check-in finds that it doesn't.
let canStepAway = true
const NO_SUCH_FUNCTION = 'PGRST202'

// "I'm still here." Resolves to { isHost } as the database has it now, or null if this person isn't
// in the group any more. It takes back the mark stepAwayBeacon left when the page was refreshed, and
// removes anyone in the group who stepped away more than 15 seconds ago and hasn't come back.
// On a database without that migration it only looks the member up.
export async function checkIn(memberId) {
  const { data: auth, error: authError } = await supabase.auth.getSession()
  if (authError) throw authError
  if (!auth.session) return null

  if (canStepAway) {
    const { data, error } = await supabase.rpc('member_check_in', { p_member_id: memberId })
    if (!error) return data.length > 0 ? { isHost: data[0].is_host } : null
    if (error.code !== NO_SUCH_FUNCTION) throw error
    canStepAway = false
  }
  const { data, error } = await supabase.from('group_members').select('is_host').eq('id', memberId).maybeSingle()
  if (error) throw error
  return data && { isHost: data.is_host }
}

// Sent as the page goes away, from a `pagehide` handler. The browser doesn't say whether the tab is
// being closed or only refreshed, so this marks the person as away: checkIn takes the mark back if
// the page returns, and removes them if it doesn't. On a database without the migration (see
// checkIn) it removes them straight away, so there a refresh still means leaving.
//
// There's no time to await a normal request here: `keepalive` lets the browser finish sending it after
// the page has started unloading. supabase-js's query builder doesn't expose fetch options like
// `keepalive`, so this hits the REST endpoint directly instead. It sends the user's own token,
// because the access rules only let you do this to yourself.
export function stepAwayBeacon(memberId) {
  const accessToken = getAccessToken()
  if (!accessToken) return

  const api = `${import.meta.env.VITE_SUPABASE_URL}/rest/v1`
  const [url, options] = canStepAway
    ? [`${api}/rpc/member_step_away`, { method: 'POST', body: JSON.stringify({ p_member_id: memberId }) }]
    : [`${api}/group_members?id=eq.${memberId}`, { method: 'DELETE' }]

  fetch(url, {
    ...options,
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    keepalive: true,
  }).catch(() => {
    // Nothing to do if this fails — the page is going regardless.
  })
}

// Whether the database has the functions from 20261222000002_carry_on_without.sql. Taken to be true
// until one turns out to be missing.
let canSpotQuiet = true

// The people in this group whose phones the database hasn't heard from for 20 seconds, as
// { id, name, isHost }. Never the person asking. A phone that is only locked is quiet too, so this is no
// reason to drop anyone by itself. On a database without that migration, nobody ever counts as quiet.
export async function fetchQuietMembers(groupId) {
  if (!canSpotQuiet) return []
  const { data, error } = await supabase.rpc('get_quiet_members', { p_group_id: groupId })
  if (error?.code === NO_SUCH_FUNCTION) {
    canSpotQuiet = false
    return []
  }
  if (error) throw error
  return data.map((m) => ({ id: m.member_id, name: m.display_name, isHost: m.is_host }))
}

// Removes someone who has gone quiet, so the round can go on without them. The database checks that
// they still are: resolves false if they came back first, or had already gone.
export async function carryOnWithout(memberId) {
  const { data, error } = await supabase.rpc('carry_on_without', { p_member_id: memberId })
  if (error) throw error
  return data
}

// Makes the person asking host, if the host has gone quiet. The old host stays in the group, votes and
// all. Resolves to whether it did.
export async function takeOverHosting(groupId) {
  const { data, error } = await supabase.rpc('take_over_hosting', { p_group_id: groupId })
  if (error) throw error
  return data
}
