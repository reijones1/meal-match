import Modal from '../../../core/components/Modal'
import { ResultContainer } from '../../../core/containers'
import SwipeDeck from './SwipeDeck'
import SwipeSettings from './SwipeSettings'
import SoundToggle from './SoundToggle'
import { GearIcon } from './icons'
import { LoadingBar } from './Loading'
import CuisineBackdrop from './CuisineBackdrop'
import MoodBackdrop from './MoodBackdrop'
import { hasMoodBackdrop } from './moodPictures'
import { cuisineStyle } from '../cuisineThemes'
import ScreenHeading from './ScreenHeading'

function SoloScreen({
  onExit,
  phase,
  settings,
  setSettings,
  settingsOpen,
  setSettingsOpen,
  building,
  deckError,
  deck,
  index,
  answers,
  isFinished,
  step,
  choosingStep2,
  winnerId,
  setWinnerId,
  handleStart,
  handleSwipe,
  canUndo,
  handleUndo,
  handleRestart,
}) {
  if (phase === 'settings') {
    return (
      <div className="screen">
        {building && <LoadingBar label="Building your deck" />}
        <button
          type="button"
          className="settings-trigger"
          onClick={() => setSettingsOpen(true)}
          aria-label="Session settings"
        >
          <GearIcon />
        </button>

        <ScreenHeading>Swipe on your own.</ScreenHeading>
        <p className="subline">Pick the moods you fancy, then the cuisines. You'll get the best three places near you.</p>
        {deckError && <p className="form-error" role="alert">{deckError}</p>}

        <div className="bottom-bar">
          <button type="button" className="btn btn-primary" onClick={handleStart} disabled={building}>
            {building ? 'Starting…' : 'Start swiping'}
          </button>
          <button type="button" className="btn-text" onClick={onExit}>
            Back to home
          </button>
        </div>

        {settingsOpen && (
          <Modal title="Settings" onClose={() => setSettingsOpen(false)}>
            <SwipeSettings settings={settings} onChange={setSettings} disabled={building} twoStep solo />
          </Modal>
        )}
      </div>
    )
  }

  if (isFinished) {
    return (
      <ResultContainer
        cuisines={deck}
        answers={answers}
        winnerId={winnerId}
        onWinner={setWinnerId}
        onRestart={handleRestart}
        restartFirst
        secondaryAction={{ label: 'Back to home', onClick: onExit }}
      />
    )
  }

  if (choosingStep2) {
    return (
      <div className="swipe-screen">
        <LoadingBar label="Choosing your cuisines" />
        <ScreenHeading>Choosing what's on the menu…</ScreenHeading>
        <p className="subline">Picking the cuisines that fit your moods.</p>
      </div>
    )
  }

  // Step 1 swipes moods: paint the whole screen in the mood that is showing.
  const moodId = step === 1 && hasMoodBackdrop(deck[index].id) ? deck[index].id : null

  return (
    <div className={`swipe-screen cuisine-screen${moodId ? ' mood-screen' : ''}`} style={cuisineStyle(deck[index])}>
      <CuisineBackdrop />
      {moodId && <MoodBackdrop moodId={moodId} />}
      <SoundToggle />
      <SwipeDeck
        deck={deck}
        index={index}
        heading={step === 1 ? 'Swipe on moods' : 'Swipe on cuisines'}
        onSwipe={handleSwipe}
        onUndo={canUndo ? handleUndo : null}
        footer={
          <>
            {step === 1 && <p className="swipe-footer">Pick the moods you fancy. Next, cuisines to match.</p>}
            <button type="button" className="btn-text swipe-exit" onClick={onExit}>
              Back to home
            </button>
          </>
        }
      />
    </div>
  )
}

export default SoloScreen
