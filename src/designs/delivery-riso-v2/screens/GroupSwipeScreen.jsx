import { initialOf } from '../../../lib/initials'
import { cuisineStyle } from '../../delivery-riso/cuisineThemes'
import SwipeDeck from './SwipeDeck'
import SoundToggle from './SoundToggle'
import CuisineBackdrop from './CuisineBackdrop'
import MoodBackdrop from './MoodBackdrop'
import { hasMoodBackdrop } from './moodPictures'
import { LoadingBar } from './Loading'
import { GroupTravelModeContainer } from '../../../core/containers'

function GroupSwipeScreen({
  group,
  isHost,
  deck,
  deckError,
  index,
  isFinished,
  totalMembers,
  presentMembers,
  hasFinished,
  hasVotedOnCurrent,
  finishedCount,
  teaseCount,
  isRematch,
  step,
  handleSwipe,
}) {
  if (deckError) {
    return <p className="restaurant-status restaurant-error">{deckError}</p>
  }

  if (deck == null) {
    return (
      <div className="swipe-screen">
        <LoadingBar label="Loading the cuisines" />
        <div className="float-skeleton" aria-hidden="true">
          <span className="riso-shadow" />
        </div>
      </div>
    )
  }

  const total = totalMembers ?? presentMembers.length
  const teaseText = teaseCount ? `${teaseCount} other${teaseCount === 1 ? '' : 's'} said yes` : null
  const round = isRematch ? 'Round 2 · Sudden death' : 'Round 1'
  const roundLabel = `${round} · ${finishedCount} of ${total} finished`
  const votedCount = presentMembers.filter((m) => hasVotedOnCurrent(m.id)).length

  // Who's voted on the cuisine on screen: filled in the text colour once they have.
  const avatars = (
    <div className="avatar-group">
      <ul className="avatar-row" aria-hidden="true">
        {presentMembers.map((m) => (
          <li
            key={m.id}
            className={`avatar avatar-small${hasVotedOnCurrent(m.id) ? ' avatar-done' : ' avatar-waiting'}`}
            title={m.display_name}
          >
            {initialOf(m.display_name)}
          </li>
        ))}
      </ul>
      <span className="avatar-caption">
        {votedCount} of {total} voted
      </span>
    </div>
  )

  if (isFinished) {
    const waiting = Math.max((totalMembers ?? 0) - finishedCount, 0)
    return (
      <div className="swipe-screen">
        <div className="swipe-top">
          <div className="avatar-group">
            <ul className="avatar-row" aria-hidden="true">
              {presentMembers.map((m) => (
                <li key={m.id} className={`avatar avatar-small${hasFinished(m.id) ? ' avatar-done' : ' avatar-waiting'}`}>
                  {initialOf(m.display_name)}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="round-label">{roundLabel}</p>
        <h1>You're done.</h1>
        <p className="subline">
          {waiting > 0 ? `Waiting for ${waiting} more ${waiting === 1 ? 'person' : 'people'} to finish…` : 'Counting the votes…'}
        </p>
      </div>
    )
  }

  // Step 1 swipes moods: paint the whole screen in the mood that is showing.
  const moodId = step === 1 && hasMoodBackdrop(deck[index]?.id) ? deck[index].id : null

  return (
    <div className={`swipe-screen cuisine-screen${moodId ? ' mood-screen' : ''}`} style={cuisineStyle(deck[index])}>
      <CuisineBackdrop />
      {moodId && <MoodBackdrop moodId={moodId} />}
      <SoundToggle />
      <SwipeDeck
        deck={deck}
        index={index}
        onSwipe={handleSwipe}
        teaseText={teaseText}
        topLeft={avatars}
        roundLabel={roundLabel}
        chips={<GroupTravelModeContainer group={group} isHost={isHost} />}
        footer={<p className="swipe-footer">Majority wins. Ties go to a sudden-death round.</p>}
      />
    </div>
  )
}

export default GroupSwipeScreen
