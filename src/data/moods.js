// The six moods for step 1 of a group round. Each cuisine in cuisines.js lists the mood ids it
// belongs to (`moods`). Everyone swipes these first; the cuisines in the moods the group liked
// become step 2 (see src/lib/moodDeck.js).
export const moods = [
  { id: 'light-fresh', title: 'Light & fresh', subtitle: 'Salads, raw fish, herbs, nothing heavy', emoji: '🥗' },
  { id: 'warm-comforting', title: 'Warm & comforting', subtitle: 'Something hearty that fills you up', emoji: '🍲' },
  { id: 'spicy-bold', title: 'Spicy & bold', subtitle: 'Heat, big flavours', emoji: '🌶️' },
  { id: 'noodles-rice', title: 'Noodles & rice', subtitle: 'Bowls, broths, stir-fries', emoji: '🍜' },
  { id: 'grill-smoke', title: 'Grill & smoke', subtitle: 'Meat, charcoal, sharing plates', emoji: '🔥' },
  { id: 'something-different', title: 'Something different', subtitle: "A cuisine you don't have often", emoji: '🧭' },
]
