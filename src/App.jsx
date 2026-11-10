import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import HomeScreen from './components/HomeScreen'
import JoinGroupScreen from './components/JoinGroupScreen'
import LobbyScreen from './components/LobbyScreen'
import GroupSwipeScreen from './components/GroupSwipeScreen'
import GroupResultsScreen from './components/GroupResultsScreen'
import SoloSwipeApp from './SoloSwipeApp'
import ThemeToggle from './components/ThemeToggle'
import { createGroup, joinGroupByCode, leaveGroupBeacon, resetGroupRound } from './lib/groups'
import { supabase } from './lib/supabase'
import './App.css'

// Loaded only when opened, so its text and screenshots stay out of the main bundle.
const HowItWorksScreen = lazy(() => import('./components/HowItWorksScreen'))

const HOST_NOTICE_MS = 5000

function App() {
  const [screen, setScreen] = useState('home') // home | help | create | join | lobby | swipe | results | solo
  const [activeGroup, setActiveGroup] = useState(null)
  const [activeMemberId, setActiveMemberId] = useState(null)
  const [isHost, setIsHost] = useState(false)
  const [showHostNotice, setShowHostNotice] = useState(false)
  const [removedFromGroup, setRemovedFromGroup] = useState(false)
  const screenRef = useRef(screen)

  useEffect(() => {
    screenRef.current = screen
  }, [screen])

  // Best-effort removal when the tab closes, on any group screen. It isn't guaranteed to run
  // (browsers don't promise unload handlers fire), so the Leave buttons are the reliable path.
  useEffect(() => {
    if (!activeMemberId) return
    function handlePageHide() {
      leaveGroupBeacon(activeMemberId)
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => window.removeEventListener('pagehide', handlePageHide)
  }, [activeMemberId])

  // The database passes host status on when the host leaves. Listening here covers every group
  // screen, so whoever takes over can carry on from wherever they are.
  useEffect(() => {
    if (!activeMemberId) return
    const channel = supabase
      .channel(`member_${activeMemberId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'group_members', filter: `id=eq.${activeMemberId}` },
        (payload) => {
          if (payload.new.is_host) {
            setIsHost(true)
            setShowHostNotice(true)
          }
        },
      )
      .on(
        // Without this, a window whose membership has gone keeps showing its old screen, and
        // anything it tries to save gets refused. For example, closing a second tab in the same
        // browser removes the member both tabs share. The lobby shows its own "removed" message.
        // DELETE events can't be filtered by group, so this checks the id.
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'group_members' },
        (payload) => {
          const onGroupScreen = screenRef.current === 'swipe' || screenRef.current === 'results'
          if (payload.old.id === activeMemberId && onGroupScreen) {
            setRemovedFromGroup(true)
          }
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [activeMemberId])

  useEffect(() => {
    if (!showHostNotice) return
    const timer = setTimeout(() => setShowHostNotice(false), HOST_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [showHostNotice])

  function enterLobby({ group, memberId, isHost: memberIsHost }) {
    setRemovedFromGroup(false)
    setActiveGroup(group)
    setActiveMemberId(memberId)
    setIsHost(memberIsHost)
    setScreen('lobby')
  }

  async function handleCreateGroup({ displayName }) {
    enterLobby(await createGroup(displayName))
  }

  async function handleJoinGroup({ roomCode, displayName }) {
    enterLobby(await joinGroupByCode(roomCode, displayName))
  }

  function handleLeaveLobby() {
    setRemovedFromGroup(false)
    setActiveGroup(null)
    setActiveMemberId(null)
    setIsHost(false)
    setScreen('home')
  }

  function handleStartSwiping(memberId) {
    setActiveMemberId(memberId)
    setScreen('swipe')
  }

  function handleAllFinished() {
    setScreen('results')
  }

  function handleQuickResult(memberId) {
    setActiveMemberId(memberId)
    setScreen('results')
  }

  function handlePlayAgain() {
    // Keep activeGroup/activeMemberId/isHost intact — we're still the same member of
    // the same group, just heading back to the lobby for another round. Only the host can
    // reopen the join screen; everyone else just goes back and waits. Best-effort, since
    // nothing on this screen depends on it having landed.
    if (isHost) {
      resetGroupRound(activeGroup.id).catch((err) => console.error('Could not reopen the group for new joins:', err))
    }
    setScreen('lobby')
  }

  // Also needs an active member: our own Leave fires the same delete event, and it can arrive
  // just after we've already gone home.
  if (removedFromGroup && activeMemberId) {
    return (
      <div className="app">
        <ThemeToggle />
        <div className="screen">
          <h1>You're no longer in this group.</h1>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={handleLeaveLobby}>
              Back to home
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <ThemeToggle />
      {showHostNotice && (
        <p className="notice" role="status">
          The host left, so you're now the host.
        </p>
      )}
      {screen === 'home' && (
        <HomeScreen
          onCreateGroup={() => setScreen('create')}
          onJoinGroup={() => setScreen('join')}
          onPlaySolo={() => setScreen('solo')}
          onHowItWorks={() => setScreen('help')}
        />
      )}
      {screen === 'help' && (
        <Suspense fallback={<div className="loading-bar" role="progressbar" aria-label="Loading" />}>
          <HowItWorksScreen onBack={() => setScreen('home')} />
        </Suspense>
      )}
      {screen === 'solo' && <SoloSwipeApp onExit={() => setScreen('home')} />}
      {screen === 'create' && (
        <JoinGroupScreen key="create" mode="create" onSubmit={handleCreateGroup} onBack={() => setScreen('home')} />
      )}
      {screen === 'join' && (
        <JoinGroupScreen key="join" mode="join" onSubmit={handleJoinGroup} onBack={() => setScreen('home')} />
      )}
      {screen === 'lobby' && activeGroup && activeMemberId && (
        <LobbyScreen
          group={activeGroup}
          memberId={activeMemberId}
          isHost={isHost}
          onLeave={handleLeaveLobby}
          onStart={handleStartSwiping}
          onQuickResult={handleQuickResult}
        />
      )}
      {screen === 'swipe' && activeGroup && activeMemberId && (
        <GroupSwipeScreen group={activeGroup} memberId={activeMemberId} onAllFinished={handleAllFinished} />
      )}
      {screen === 'results' && activeGroup && activeMemberId && (
        <GroupResultsScreen
          group={activeGroup}
          memberId={activeMemberId}
          isHost={isHost}
          onLeave={handleLeaveLobby}
          onPlayAgain={handlePlayAgain}
          onStart={handleStartSwiping}
        />
      )}
    </div>
  )
}

export default App
