import SwipeDeck from './SwipeDeck'
import SoundToggle from './SoundToggle'

function GroupSwipeScreen({
  deck,
  deckError,
  index,
  isFinished,
  totalMembers,
  finishedCount,
  teaseCount,
  handleSwipe,
}) {
  const teaseText = teaseCount ? `${teaseCount} other${teaseCount === 1 ? '' : 's'} already said yum!` : null

  if (deckError) {
    return <p className="restaurant-status restaurant-error">{deckError}</p>
  }

  if (deck == null) {
    return <p className="restaurant-status">Loading deck…</p>
  }

  return (
    <div className="app">
      {!isFinished && <SoundToggle />}
      <h1 className="app-title">Meal Match</h1>
      <p className="group-progress">
        {totalMembers == null ? 'Loading group…' : `${finishedCount} of ${totalMembers} have finished`}
      </p>

      {isFinished ? (
        <p className="restaurant-status">You're all done! Waiting on the rest of the group…</p>
      ) : (
        <SwipeDeck deck={deck} index={index} onSwipe={handleSwipe} teaseText={teaseText} />
      )}
    </div>
  )
}

export default GroupSwipeScreen
