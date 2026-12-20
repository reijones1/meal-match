import { supabase } from './supabase'

// DEVELOPMENT ONLY. Loaded by main.jsx only under `npm run dev`, so it never ships to the live
// site. Type `await mealMatchCheck()` in the browser console to see what this window can read
// and change, using its own sign-in. Nothing here needs keys pasted in.

const TABLES = [
  'groups',
  'group_members',
  'member_locations',
  'swipes',
  'group_tallies',
  'session_results',
  'group_restaurant_results',
  'tiebreak_previews',
  'tiebreak_votes',
  'food_items',
]

export async function mealMatchCheck() {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  const userId = session?.user?.id ?? null
  console.log(userId ? `Signed in as user ${userId.slice(0, 8)}` : 'Not signed in')

  const reads = []
  let groups = []
  let myMemberships = []
  for (const table of TABLES) {
    const { data, error } = await supabase.from(table).select('*').limit(100)
    if (error) {
      reads.push({ table, result: `refused (${error.code})`, details: '' })
      continue
    }
    let details = ''
    if (table === 'groups') {
      groups = data
      details = `room codes: ${data.map((g) => g.room_code).join(', ') || 'none'}`
    } else if (table === 'group_members') {
      myMemberships = data.filter((m) => m.user_id === userId)
      const hasLocationColumns = data.some((m) => 'lat' in m || 'lng' in m)
      details = `names: ${data.map((m) => m.display_name).join(', ') || 'none'}; location columns: ${hasLocationColumns ? 'PRESENT (bad)' : 'none'}`
    } else if (table === 'member_locations') {
      details = `${data.filter((r) => myMemberships.some((m) => m.id === r.member_id)).length} of them mine`
    }
    reads.push({ table, result: `${data.length} rows`, details })
  }
  console.table(reads)

  // The lobby map's function. A host should get ~100 m points (3 decimals at most); a member who
  // isn't the host should get points rounded to 2 decimals, for their own group only; asking
  // about a group this window isn't in should return nothing.
  const lobby = []
  if (userId) {
    const decimals = (n) => (String(n).split('.')[1] ?? '').length
    for (const g of groups) {
      const isHost = myMemberships.some((m) => m.group_id === g.id && m.is_host)
      const { data, error } = await supabase.rpc('get_group_member_locations', { p_group_id: g.id })
      if (error) {
        lobby.push({ test: `Lobby locations for ${g.room_code}`, result: `refused (${error.code})` })
        continue
      }
      const maxDecimals = Math.max(0, ...data.flatMap((r) => [decimals(r.lat), decimals(r.lng)]))
      const limit = isHost ? 3 : 2
      lobby.push({
        test: `Lobby locations for ${g.room_code} (${isHost ? 'host' : 'not host'})`,
        result: `${data.length} points, up to ${maxDecimals} decimals`,
        verdict: maxDecimals <= limit ? 'ok' : `TOO PRECISE (bad): ${isHost ? 'host' : 'non-host'} should get at most ${limit}`,
      })
    }
    const stranger = '00000000-0000-4000-8000-000000000000'
    const { data: other, error: otherError } = await supabase.rpc('get_group_member_locations', { p_group_id: stranger })
    lobby.push({
      test: 'Lobby locations for a group I am not in',
      result: otherError ? `refused (${otherError.code})` : `${other.length} points`,
      verdict: otherError || other.length === 0 ? 'ok' : 'LEAK (bad)',
    })
  } else {
    const { data, error } = await supabase.rpc('get_group_member_locations', { p_group_id: '00000000-0000-4000-8000-000000000000' })
    lobby.push({
      test: 'Lobby locations, not signed in',
      result: error ? `refused (${error.code})` : `${data.length} points`,
      verdict: error || data.length === 0 ? 'ok' : 'LEAK (bad)',
    })
  }
  console.table(lobby)

  const writes = []
  if (userId) {
    const { error: hostError } = await supabase.from('group_members').update({ is_host: true }).eq('user_id', userId)
    writes.push({ test: 'Make myself host', result: hostError ? `refused (${hostError.code})` : 'ALLOWED (bad)' })

    for (const g of groups) {
      if (myMemberships.some((m) => m.group_id === g.id && m.is_host)) continue
      // Writes the value it already has, so even if this were wrongly allowed, nothing changes.
      const { data, error } = await supabase
        .from('groups')
        .update({ radius_miles: g.radius_miles })
        .eq('id', g.id)
        .select('id')
      const changed = data?.length ?? 0
      writes.push({
        test: `Change settings of ${g.room_code} (not host)`,
        result: error ? `refused (${error.code})` : changed === 0 ? 'refused (0 rows changed)' : 'ALLOWED (bad)',
      })
    }
  }
  if (writes.length) console.table(writes)
  return 'Done. Compare the tables above with the checklist.'
}
