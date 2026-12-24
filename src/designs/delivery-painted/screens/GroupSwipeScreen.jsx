import { initialOf } from '../../../lib/initials'
import { cuisineStyle } from '../cuisineThemes'
import SwipeDeck from './SwipeDeck'
import SoundToggle from './SoundToggle'
import QuietPeople from './QuietPeople'
import CuisineBackdrop from './CuisineBackdrop'
import MoodBackdrop from './MoodBackdrop'
import { hasMoodBackdrop } from './moodPictures'
import { LoadingBar } from './Loading'
import ScreenHeading from './ScreenHeading'
import YourYeses from './YourYeses'
import { listNames } from '../listNames'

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
  isHost,
  choosingStep2,
  buildError,
  votesUnsaved,
  quiet,
  handleRetryStep2,
  handleSwipe,
  canUndo,
  handleUndo,
  myYeses,
  waitingForNames,
}) {
  if (deckError) {
    return <p className="restaurant-status restaurant-error" role="alert">{deckError}</p>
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
      {/* Empty until the names have loaded, not a flash of "0 of 0 finished". */}
      <span className="avatar-caption">{totalMembers != null && `${finishedCount} of ${totalMembers} finished`}</span>
    </div>
  )

  // Everyone has swiped the moods, and the host's app is choosing the cuisines for step 2.
  if (isFinished && choosingStep2) {
    return (
      <div className="swipe-screen">
        <div className="swipe-top">{avatars}</div>
        <p className="round-label">{roundLabel}</p>
        <ScreenHeading>Choosing what's on the menu…</ScreenHeading>
        <p className="subline">Everyone's voted. Picking the cuisines that fit your moods.</p>
        {buildError && isHost && (
          <>
            <p className="form-error" role="alert">{buildError}</p>
            <button type="button" className="btn btn-primary" onClick={handleRetryStep2}>
              Try again
            </button>
          </>
        )}
      </div>
    )
  }

  if (isFinished) {
    const waiting = Math.max((totalMembers ?? 0) - finishedCount, 0)
    return (
      <div className="swipe-screen">
        <div className="swipe-top">{avatars}</div>
        <p className="round-label">{roundLabel}</p>
        <ScreenHeading>You're done.</ScreenHeading>
        <p className="subline" role="status">
          {votesUnsaved
            ? 'Your last votes are still saving. Check your signal…'
            : waiting > 0
              ? // Two or three names are more use than a number. The circles above already show who's done.
                waitingForNames.length === waiting && waiting <= 3
                ? `Waiting for ${listNames(waitingForNames)}…`
                : `Waiting for ${waiting} more ${waiting === 1 ? 'person' : 'people'} to finish…`
              : 'Counting the votes…'}
        </p>
        <QuietPeople {...quiet} />
        <YourYeses items={myYeses} />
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
        onUndo={canUndo ? handleUndo : null}
        teaseText={teaseText}
        topLeft={avatars}
        roundLabel={roundLabel}
        heading={step === 1 ? 'Swipe on moods' : 'Swipe on cuisines'}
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
