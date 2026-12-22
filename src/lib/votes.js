// Pure helpers for keeping track of who has voted for what while a round is played (no database).
// Votes are kept as { [memberId]: { [cardName]: liked } }.

// Adds votes to what is already known. Votes are never taken back within a round, so this only ever
// adds: an out-of-date answer from the database can't undo a newer live update. Returns the same
// object when nothing is new, so the screen isn't redrawn for nothing.
export function addVotes(known, rows) {
  let next = known
  for (const { member_id: memberId, cuisine_name: name, liked } of rows) {
    if (next[memberId]?.[name] !== undefined) continue
    if (next === known) next = { ...known }
    next[memberId] = { ...next[memberId], [name]: Boolean(liked) }
  }
  return next
}

// Whether this member has voted on every card. Only votes for cards on this deck count.
export function hasFinishedDeck(votes, memberId, deck) {
  const mine = votes[memberId]
  return deck != null && mine != null && deck.every((item) => mine[item.name] !== undefined)
}

// How many people other than `memberId` said yes to a card.
export function countOtherLikes(votes, name, memberId) {
  return Object.entries(votes).filter(([id, cards]) => id !== memberId && cards[name]).length
}

// Puts the cards this person has already voted on first, so someone who comes back mid-round
// carries on from their next card and the progress count is right.
export function resumeDeck(deck, votes, memberId) {
  const mine = votes[memberId] ?? {}
  const done = deck.filter((item) => mine[item.name] !== undefined)
  const left = deck.filter((item) => mine[item.name] === undefined)
  return { deck: [...done, ...left], index: done.length }
}
