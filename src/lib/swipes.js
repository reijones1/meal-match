import { supabase } from './supabase'

// `reaction` is null for an ordinary yes or no, 'craving' (a strong yes) or 'not_tonight' (a veto).
// It is only sent when there is one, so an ordinary swipe works even on a database that doesn't
// have the column yet (see supabase/migrations/20261220000001_craving_and_veto.sql).
export const REACTIONS = { CRAVING: 'craving', NOT_TONIGHT: 'not_tonight' }

export async function recordSwipe(groupId, memberId, cuisineName, liked, reaction = null) {
  const { error } = await supabase
    .from('swipes')
    .insert({ group_id: groupId, member_id: memberId, cuisine_name: cuisineName, liked, ...(reaction ? { reaction } : {}) })

  if (error) throw error
}

const UNDEFINED_COLUMN = '42703'

export async function fetchGroupSwipes(groupId) {
  const { data, error } = await supabase
    .from('swipes')
    .select('member_id, cuisine_name, liked, reaction')
    .eq('group_id', groupId)

  if (!error) return data
  // The database hasn't had the reaction column added yet: everything is an ordinary yes or no.
  if (error.code === UNDEFINED_COLUMN) {
    const plain = await supabase.from('swipes').select('member_id, cuisine_name, liked').eq('group_id', groupId)
    if (plain.error) throw plain.error
    return plain.data
  }
  throw error
}

// Clears a group's swipes before a new round begins. Without this, a replayed round's
// "who's finished" count and vote tally would be contaminated by the previous round's
// rows — swipes carry no round marker of their own, so group_id alone can't tell them apart.
export async function clearGroupSwipes(groupId) {
  const { error } = await supabase.from('swipes').delete().eq('group_id', groupId)
  if (error) throw error
}
