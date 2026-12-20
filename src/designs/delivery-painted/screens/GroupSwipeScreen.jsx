import { initialOf } from '../../../lib/initials'
import { cuisineStyle } from '../cuisineThemes'
import SwipeDeck from './SwipeDeck'
import SoundToggle from './SoundToggle'
import CuisineBackdrop from './CuisineBackdrop'
import MoodBackdrop from './MoodBackdrop'
import { hasMoodBackdrop } from './moodPictures'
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
  isRematch,
  step,
  reactionsEnabled,
  cravingAvailable,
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
  const roundLabel = isRematch ? 'Round 2 · Sudden death' : 'Round 1'

  // Who's finished: filled in the text colour once they've swiped every card.
  const avatars = (
    <div className="avatar-group">
      <ul className="avatar-row" aria-hidden="true">
        {presentMembers.map((m) => (
          <li key={m.id} className={`avatar avatar-small${hasFinished(m.id) ? ' avatar-done' : ' avatar-waiting'}`} title={m.display_name}>
            {initialOf(m.display_name)}
          </li>
        ))}
      </ul>
      <span className="avatar-caption">
        {finishedCount} of {total} finished
      </span>
    </div>
  )

  if (isFinished) {
    const waiting = Math.max((totalMembers ?? 0) - finishedCount, 0)
    return (
      <div className="swipe-screen">
        <div className="swipe-top">{avatars}</div>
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
        reactions={reactionsEnabled}
        cravingAvailable={cravingAvailable}
        footer={
          <p className="swipe-footer">
            {step === 1
              ? 'Pick the moods you fancy. Next, cuisines to match.'
              : reactionsEnabled
                ? 'Most yeses wins. You get one Craving (worth 1½ yeses). Not tonight rules a cuisine out for everyone.'
                : 'Most yeses wins.'}
          </p>
        }
      />
    </div>
  )
}

export default GroupSwipeScreen
