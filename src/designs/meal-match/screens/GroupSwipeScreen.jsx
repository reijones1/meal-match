import { initialOf } from '../../../lib/initials'
import SwipeDeck from './SwipeDeck'
import MoodBackdrop from './MoodBackdrop'
import { hasMoodBackdrop } from './moodPictures'
import SoundToggle from './SoundToggle'
import QuietPeople from './QuietPeople'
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
  step,
  keptMoods,
  isMixedDeck,
  nearbyFiltered,
  choosingStep2,
  buildError,
  votesUnsaved,
  quiet,
  handleRetryStep2,
  isHost,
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

  const stepLabel = step ? (
    <p className="step-label">Step {step} of 2</p>
  ) : null

  if (isFinished && choosingStep2) {
    return (
      <div className="swipe-screen">
        <div className="swipe-top">{avatarRow}</div>
        {stepLabel}
        <h1>Choosing what's on the menu…</h1>
        <p className="subline">Everyone's voted. Picking the cuisines that fit your moods.</p>
        {buildError && isHost && (
          <>
            <p className="form-error">{buildError}</p>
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
        <div className="swipe-top">{avatarRow}</div>
        {stepLabel}
        <h1>You're done.</h1>
        <p className="subline">
          {votesUnsaved
            ? 'Your last votes are still saving. Check your signal…'
            : waiting > 0
              ? `Waiting for ${waiting} more ${waiting === 1 ? 'person' : 'people'} to finish…`
              : 'Counting the votes…'}
        </p>
        <QuietPeople {...quiet} />
      </div>
    )
  }

  // Step 1 swipes moods: paint the whole screen in the mood that is showing.
  const moodId = step === 1 && hasMoodBackdrop(deck[index]?.id) ? deck[index].id : null

  return (
    <div className={`swipe-screen${moodId ? ' swipe-screen-mood' : ''}`}>
      {moodId && <MoodBackdrop moodId={moodId} />}
      <SoundToggle />
      {stepLabel}
      {step === 2 && index === 0 && (
        <div className="step-banner">
          <p>
            {isMixedDeck
              ? "Nobody picked a mood, so here's a bit of everything."
              : `You're all in the mood for: ${keptMoods.join(', ')}`}
          </p>
          {nearbyFiltered && <p className="step-banner-note">Only cuisines with good options near you.</p>}
        </div>
      )}
      <SwipeDeck deck={deck} index={index} onSwipe={handleSwipe} teaseText={teaseText} topLeft={avatarRow} reactions={reactionsEnabled} cravingAvailable={cravingAvailable} />
      <p className="swipe-footer">
        {step === 1
          ? 'Pick the moods you fancy. Next, cuisines to match.'
          : reactionsEnabled
            ? 'Most yeses wins. You get one Craving (worth 1½ yeses). Not tonight rules a cuisine out for everyone.'
            : 'Most yeses wins.'}
      </p>
    </div>
  )
}

export default GroupSwipeScreen
