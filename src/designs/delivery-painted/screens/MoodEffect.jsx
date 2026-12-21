// The small animated effect that suits each mood's food (steam, smoke, embers, sparkles, drifting spice).
// It is drawn on the swipe card (CardFace) so it moves with the food. Plain CSS: see "Mood backdrop"
// in styles.css; switched off for people who ask their device for reduced motion.

// Which effect each mood gets, and how many pieces it is made of.
export const EFFECTS = {
  'noodles-rice': { kind: 'steam', count: 6 },
  'warm-comforting': { kind: 'steam', count: 6 },
  'grill-smoke': { kind: 'smoke', count: 7 },
  'spicy-bold': { kind: 'embers', count: 14 },
  'light-fresh': { kind: 'sparkle', count: 12 },
  'something-different': { kind: 'dust', count: 16 },
}

// Fixed, repeatable "random" numbers between 0 and 1, so the pieces sit in the same places on every
// render (Math.random in render would move them every time the screen updates).
const unit = (i, salt) => {
  const v = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return v - Math.floor(v)
}

export function Effect({ kind, count }) {
  return (
    <div className={`mood-fx mood-fx-${kind}`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          style={{
            '--x': `${(unit(i, 1) * 100).toFixed(1)}`,
            '--delay': `${(-unit(i, 2) * 12).toFixed(2)}s`,
            '--dur': `${(0.7 + unit(i, 3) * 0.6).toFixed(2)}`,
            '--size': (0.6 + unit(i, 4) * 0.8).toFixed(2),
            '--drift': `${((unit(i, 5) - 0.5) * 60).toFixed(0)}px`,
            '--y': `${(unit(i, 6) * 100).toFixed(1)}`,
          }}
        />
      ))}
    </div>
  )
}

