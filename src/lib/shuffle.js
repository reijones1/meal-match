// Fisher-Yates — returns a new shuffled array, doesn't mutate the input.
export function shuffleArray(array) {
  const result = [...array]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// A shuffle that comes out the same every time for the same `seed`, whatever order the items arrive
// in. Group decks use it, so someone who refreshes finds their cards in the order they left them.
export function shuffleBySeed(array, seed, nameOf = String) {
  return array
    .map((item) => ({ item, rank: scramble(`${nameOf(item)} ${seed}`) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item)
}

// Turns text into a number that looks random but is always the same for the same text (FNV-1a, with
// a final mix so that similar texts end up far apart).
function scramble(text) {
  let n = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) n = Math.imul(n ^ text.charCodeAt(i), 0x01000193)
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b)
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35)
  return (n ^ (n >>> 16)) >>> 0
}
