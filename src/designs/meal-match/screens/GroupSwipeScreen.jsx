import { initialOf } from '../../../lib/initials'
import SwipeDeck from './SwipeDeck'
import SoundToggle from './SoundToggle'
import { LoadingBar } from './Loading'

function GroupSwipeScreen({
  deck,
  deckError,
  index,
  isFinished,
  totalMembers,
  presentMembers,
  hasFinished,
  finishedCount,
  teaseCount,
  handleSwipe,
}) {
  if (deckError) {
    return <p className="restaurant-status restaurant-error">{deckError}</p>
  }

  if (deck == null) {
    return (
      <div className="swipe-screen">
        <LoadingBar label="Loading the cards" />
        <div className="card-stack skeleton" aria-hidden="true" />
      </div>
    )
  }

  const teaseText = teaseCount ? `${teaseCount} other${teaseCount === 1 ? '' : 's'} said yes` : null

  // Members still in the group, filled in once they've swiped every card.
  const avatarRow = (
    <ul className="avatar-row" aria-label={`${finishedCount} of ${totalMembers ?? presentMembers.length} finished`}>
      {presentMembers.map((m) => (
        <li key={m.id} className={`avatar avatar-small${hasFinished(m.id) ? ' avatar-done' : ' avatar-waiting'}`} title={m.display_name}>
          {initialOf(m.display_name)}
        </li>
      ))}
    </ul>
  )

  if (isFinished) {
    const waiting = Math.max((totalMembers ?? 0) - finishedCount, 0)
    return (
      <div className="swipe-screen">
        <div className="swipe-top">{avatarRow}</div>
        <h1>You're done.</h1>
        <p className="subline">
          {waiting > 0 ? `Waiting for ${waiting} more ${waiting === 1 ? 'person' : 'people'} to finish…` : 'Counting the votes…'}
        </p>
      </div>
    )
  }

  return (
    <div className="swipe-screen">
      <SoundToggle />
      <SwipeDeck deck={deck} index={index} onSwipe={handleSwipe} teaseText={teaseText} topLeft={avatarRow} />
      <p className="swipe-footer">Majority wins. Ties get one rematch round.</p>
    </div>
  )
}

export default GroupSwipeScreen
