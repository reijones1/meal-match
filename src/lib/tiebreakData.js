import { supabase } from './supabase'

// Database access for the restaurant head-to-head (tiebreak_previews and tiebreak_votes). The
// rules about who may write what live in the database, not here.

export async function fetchTiebreakPreviews(groupId) {
  const { data, error } = await supabase.from('tiebreak_previews').select().eq('group_id', groupId)
  if (error) throw error
  return data
}

// Host only. Upsert, so a retry replaces a failed preview instead of colliding with it.
export async function saveTiebreakPreview(groupId, preview) {
  const { error } = await supabase
    .from('tiebreak_previews')
    .upsert({ ...preview, group_id: groupId }, { onConflict: 'group_id,cuisine_name' })
  if (error) throw error
}

export async function fetchTiebreakVotes(groupId) {
  const { data, error } = await supabase.from('tiebreak_votes').select('member_id, cuisine_name').eq('group_id', groupId)
  if (error) throw error
  return data
}

// One vote per person: a second one is refused by the database.
export async function recordTiebreakVote(groupId, memberId, cuisineName) {
  const { error } = await supabase
    .from('tiebreak_votes')
    .insert({ group_id: groupId, member_id: memberId, cuisine_name: cuisineName })
  if (error) throw error
}

// Cleared at the start of every round, with the swipes and the tally. Host only.
export async function clearTiebreak(groupId) {
  const votes = await supabase.from('tiebreak_votes').delete().eq('group_id', groupId)
  if (votes.error) throw votes.error
  const previews = await supabase.from('tiebreak_previews').delete().eq('group_id', groupId)
  if (previews.error) throw previews.error
}
