import Modal from '../../../core/components/Modal'
import { ResultContainer, TravelPreferenceContainer } from '../../../core/containers'
import SwipeDeck from './SwipeDeck'
import SwipeSettings from './SwipeSettings'
import SoundToggle from './SoundToggle'
import { GearIcon } from './icons'
import { LoadingBar } from './Loading'
import CuisineBackdrop from './CuisineBackdrop'
import { cuisineStyle } from '../../delivery-riso/cuisineThemes'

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
  handleStart,
  handleSwipe,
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

        <h1>Swipe on your own.</h1>
        <p className="subline">Say yes or pass to each cuisine, then see places near you for your favourite.</p>
        {deckError && <p className="form-error">{deckError}</p>}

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
            <SwipeSettings settings={settings} onChange={setSettings} disabled={building} />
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
        onRestart={handleRestart}
        secondaryAction={{ label: 'Back to home', onClick: onExit }}
      />
    )
  }

  return (
    <div className="swipe-screen cuisine-screen" style={cuisineStyle(deck[index])}>
      <CuisineBackdrop />
      <SoundToggle />
      <SwipeDeck
        deck={deck}
        index={index}
        onSwipe={handleSwipe}
        chips={<TravelPreferenceContainer onDark />}
        footer={
          <button type="button" className="btn-text swipe-exit" onClick={onExit}>
            Back to home
          </button>
        }
      />
    </div>
  )
}

export default SoloScreen
