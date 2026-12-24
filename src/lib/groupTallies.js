import { supabase } from './supabase'

const UNIQUE_VIOLATION = '23505'

export async function fetchGroupTally(groupId) {
  const { data, error } = await supabase.from('group_tallies').select().eq('group_id', groupId).maybeSingle()
  if (error) throw error
  return data // null if not computed yet
}

// Guarded by the unique constraint on group_id: if another client's insert wins the
// race, this catches the resulting 23505 and returns their row instead of throwing.
export async function createGroupTally(groupId, candidateCuisines, winningCuisine) {
  const { data, error } = await supabase
    .from('group_tallies')
    .insert({
      group_id: groupId,
      candidate_cuisines: candidateCuisines,
      winning_cuisine: winningCuisine,
      decided_at: winningCuisine ? new Date().toISOString() : null,
    })
    .select()
    .single()

  if (!error) return data
  if (error.code === UNIQUE_VIOLATION) return fetchGroupTally(groupId)
  throw error
}

// Clears any leftover tally from a previous round before a new one begins (either a
// full swipe session or a quick-pick). Without this, a group's second play-through
// would collide with the unique(group_id) constraint, and the race-guard fallback in
// createGroupTally would incorrectly hand back the *previous* round's stale winner.
export async function clearGroupTally(groupId) {
  const { error } = await supabase.from('group_tallies').delete().eq('group_id', groupId)
  if (error) throw error
}

export async function resolveGroupTally(groupId, winningCuisine) {
  const { data, error } = await supabase
    .from('group_tallies')
    .update({ winning_cuisine: winningCuisine, decided_at: new Date().toISOString() })
    .eq('group_id', groupId)
    .select()
    .single()

  if (error) throw error
  return data
}

// The host opting out of the offered rematch round, straight to the manual tie-break
// picker instead. Broadcasts through the same group_tallies UPDATE subscription every
// client already listens on — no separate sync path needed.
export async function skipRematch(groupId) {
  const { data, error } = await supabase
    .from('group_tallies')
    .update({ skip_rematch: true })
    .eq('group_id', groupId)
    .select()
    .single()

  if (error) throw error
  return data
}

// The head-to-head vote is over but still tied: narrow the candidates to the cuisines that tied on
// votes and go to the host's pick. skip_rematch is what moves everyone from the vote to that
// screen, the same flag "Skip and decide now" sets.
export async function narrowTally(groupId, candidateCuisines) {
  const { data, error } = await supabase
    .from('group_tallies')
    .update({ candidate_cuisines: candidateCuisines, skip_rematch: true })
    .eq('group_id', groupId)
    .select()
    .single()

  if (error) throw error
  return data
}

// Before the head-to-head: more than 4 cuisines tied, so only 4 (chosen at random) go forward.
export async function narrowCandidates(groupId, candidateCuisines) {
  const { data, error } = await supabase
    .from('group_tallies')
    .update({ candidate_cuisines: candidateCuisines })
    .eq('group_id', groupId)
    .select()
    .single()

  if (error) throw error
  return data
}

// The counting rules live in voteRules.js (no database, so they can be tested alone).
export { computeMajorityResult, countYeses, CRAVING_WEIGHT, laterTally, rankCuisines } from './voteRules'
