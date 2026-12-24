import { Suspense } from 'react'
import { useDesign } from './designContext'
import { useAppSession } from './hooks/useAppSession'
import LeaveGroupDialog from './components/LeaveGroupDialog'
import {
  GroupResultContainer,
  GroupSwipeContainer,
  JoinContainer,
  LobbyContainer,
  SoloContainer,
} from './containers'

// Decides which screen is showing (shared logic) and renders the selected design's version.
function Router() {
  const session = useAppSession()
  const { screens } = useDesign()
  const { Chrome, RemovedFromGroup, Home, Help, HelpFallback } = screens
  const {
    returning,
    screen,
    setScreen,
    activeGroup,
    activeMemberId,
    isHost,
    hostNotice,
    removedFromGroup,
    seenTallyId,
    inviteCode,
    askingToLeave,
    handleStay,
    handleLeaveAfterBack,
    handleBackFromJoin,
    handleCreateGroup,
    handleJoinGroup,
    handleLeaveLobby,
    handleStartSwiping,
    handleAllFinished,
    handleQuickResult,
    handlePlayAgain,
  } = session

  // A refresh in the middle of a group: a loading bar rather than a flash of the home page.
  if (returning) {
    return (
      <div className="app">
        <HelpFallback />
      </div>
    )
  }

  // Also needs an active member: our own Leave fires the same delete event, and it can arrive
  // just after we've already gone home.
  if (removedFromGroup && activeMemberId) {
    return (
      <div className="app">
        <Chrome />
        <RemovedFromGroup onHome={handleLeaveLobby} />
      </div>
    )
  }

  // The page wrapper is the same element in every design, and the design's own extras (Chrome)
  // sit beside the screen rather than around it. So switching designs never remounts the
  // screen's container, and its state (a half-swiped deck, say) survives the switch.
  const inGroup = activeGroup && activeMemberId
  return (
    <div className="app">
      <Chrome hostNotice={hostNotice} />
      {screen === 'home' && (
        <Home
          onCreateGroup={() => setScreen('create')}
          onJoinGroup={() => setScreen('join')}
          onPlaySolo={() => setScreen('solo')}
          onHowItWorks={() => setScreen('help')}
        />
      )}
      {screen === 'help' && (
        <Suspense fallback={<HelpFallback />}>
          <Help onBack={() => setScreen('home')} />
        </Suspense>
      )}
      {screen === 'solo' && <SoloContainer onExit={() => setScreen('home')} />}
      {screen === 'create' && (
        <JoinContainer key="create" mode="create" onSubmit={handleCreateGroup} onBack={() => setScreen('home')} />
      )}
      {screen === 'join' && (
        <JoinContainer
          key={`join-${inviteCode}`}
          mode="join"
          inviteCode={inviteCode}
          onSubmit={handleJoinGroup}
          onBack={handleBackFromJoin}
        />
      )}
      {screen === 'lobby' && inGroup && (
        <LobbyContainer
          group={activeGroup}
          memberId={activeMemberId}
          isHost={isHost}
          seenTallyId={seenTallyId}
          onLeave={handleLeaveLobby}
          onStart={handleStartSwiping}
          onQuickResult={handleQuickResult}
        />
      )}
      {screen === 'swipe' && inGroup && (
        <GroupSwipeContainer group={activeGroup} memberId={activeMemberId} isHost={isHost} onAllFinished={handleAllFinished} />
      )}
      {screen === 'results' && inGroup && (
        <GroupResultContainer
          group={activeGroup}
          memberId={activeMemberId}
          isHost={isHost}
          onLeave={handleLeaveLobby}
          onPlayAgain={handlePlayAgain}
          onStart={handleStartSwiping}
        />
      )}
      {askingToLeave && inGroup && <LeaveGroupDialog onStay={handleStay} onLeave={handleLeaveAfterBack} />}
    </div>
  )
}

export default Router
