import { supabase } from './supabase'

// The group's vote on one restaurant. The database runs it (20261223000002_place_vote.sql): it chooses the
// places from the group's saved list, counts, settles ties and closes the vote. The app asks how it stands and
// passes on taps. Each of these resolves to the vote as it is afterwards, for the person asking:
//   { id, places, voted, total, myPlace, chosen, wasTie, canDecide }
// `places` are as saved in the list, best first. `chosen` is null while the vote is open.

const NO_SUCH_FUNCTION = 'PGRST202'
let canVote = true // until it turns out that the database doesn't have that migration

// Opens the vote if it's time for one. Null if it isn't: no list yet, fewer than two places on it, nobody else
// in the group, or a database without the migration. Then a round ends on the list.
export async function openPlaceVote(groupId) {
  if (!canVote) return null
  const { data, error } = await supabase.rpc('open_place_vote', { p_group_id: groupId })
  if (error?.code === NO_SUCH_FUNCTION) {
    canVote = false
    return null
  }
  return answer(data, error)
}

// Null from either of these means that vote is over and another has started, or is about to.
export async function castPlaceVote(voteId, placeId) {
  const { data, error } = await supabase.rpc('cast_place_vote', { p_ballot_id: voteId, p_place_id: placeId })
  return answer(data, error)
}

export async function decidePlaceVote(voteId) {
  const { data, error } = await supabase.rpc('decide_place_vote', { p_ballot_id: voteId })
  return answer(data, error)
}

function answer(data, error) {
  if (error) throw error
  if (!data) return null
  const find = (placeId) => data.places.find((place) => place.id === placeId) ?? null
  return {
    id: data.id,
    places: data.places,
    voted: data.voted,
    total: data.total,
    myPlace: find(data.my_place_id),
    chosen: find(data.chosen_place_id),
    wasTie: data.was_tie,
    canDecide: data.can_decide,
  }
}
