import { keepTrying } from './keepTrying'
import { supabase } from './supabase'

// `reaction` is null for an ordinary yes or no, 'craving' (a strong yes) or 'not_tonight' (a veto).
// It is only sent when there is one, so an ordinary swipe works even on a database that doesn't
// have the column yet (see supabase/migrations/20261220000001_craving_and_veto.sql).
export const REACTIONS = { CRAVING: 'craving', NOT_TONIGHT: 'not_tonight' }

const ALREADY_SAVED = '23505'
// No answer at all, a sign-in being renewed, or the server being busy. Anything else is the database
// saying no, and asking again won't change that.
const worthRetrying = (status) => status === 0 || status >= 500 || [401, 408, 429].includes(status)

// Saves a vote, and keeps trying until it's in: the round can't go on until everyone's votes are, so
// one lost to a moment of bad signal would leave the whole group waiting. Saving the same vote twice
// is harmless, because the database keeps one per person and card.
// Resolves true once saved, or false if the database refused it (the round has moved on, or this
// person has left) or `signal` was aborted. `onTrouble` is called each time a try fails.
export function recordSwipe(groupId, memberId, cuisineName, liked, reaction = null, { signal, onTrouble } = {}) {
  const vote = { group_id: groupId, member_id: memberId, cuisine_name: cuisineName, liked, ...(reaction ? { reaction } : {}) }
  return keepTrying(
    async (thisTry) => {
      const { error, status } = await supabase.from('swipes').insert(vote).abortSignal(thisTry)
      if (!error || error.code === ALREADY_SAVED) return 'done'
      if (signal?.aborted) return 'stop'
      console.warn('Could not save a vote:', error.message)
      if (!worthRetrying(status)) return 'stop'
      onTrouble?.()
      return 'retry'
    },
    { signal },
  )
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

// Clears only the votes for these cards, so it's safe to run once people are voting on other ones.
export async function clearVotesFor(groupId, cardNames) {
  const { error } = await supabase.from('swipes').delete().eq('group_id', groupId).in('cuisine_name', cardNames)
  if (error) throw error
}
