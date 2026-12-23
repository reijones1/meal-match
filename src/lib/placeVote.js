import { placeMapsUrl } from './mapsUrl.js'
import { share } from './share.js'

// The words around the group's vote on one restaurant, and sending the answer to a chat. The database does the
// voting itself (placeVoteData.js). No database or React here, so it can be tested alone.

// The line under the headline. `startedAgain`: this phone has already shown another vote, so the places have
// changed under anyone who was looking at them. Only a count, never who voted for what.
export function describePlaceVote({ places, voted, total, myPlace, chosen, wasTie }, { startedAgain = false } = {}) {
  if (chosen) {
    if (voted === 0 && chosen.id === places[0].id) return 'Nobody voted, so this is the one at the top of the list.'
    if (wasTie) return 'It was a tie, so this is the one higher on the list.'
    return voted < total ? 'It had the most votes. This is the place.' : "Everyone's voted. This is the place."
  }
  const count = `${voted} of ${total} have voted.`
  if (myPlace) return `You voted for ${myPlace.name}. ${count}`
  return `${startedAgain ? 'Here are some new places. ' : ''}Pick where to go. ${count}`
}

// "Send to the chat": only the restaurant's name and its Google Maps page, nothing about the group.
export function sendPlace({ id, name }, browser) {
  const url = placeMapsUrl(id, name)
  return share({ text: name, url }, placeMessage({ id, name }), browser)
}

// The same as plain text: what gets copied, or shown if the browser won't copy either.
export function placeMessage({ id, name }) {
  return `${name}\n${placeMapsUrl(id, name)}`
}
