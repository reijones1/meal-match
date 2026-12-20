// "4 of 12" for the top row; the thin bar under it is drawn by SwipeDeck.
function DeckProgress({ total, index }) {
  const current = Math.min(index + 1, total)
  return (
    <p className="deck-progress" role="progressbar" aria-valuenow={current} aria-valuemin={1} aria-valuemax={total}>
      {current} of {total}
    </p>
  )
}

export default DeckProgress
