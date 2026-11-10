import { useEffect, useRef, useState } from 'react'
import { createGroup, joinGroupByCode, leaveGroupBeacon, resetGroupRound } from '../../lib/groups'
import { supabase } from '../../lib/supabase'

// Which screen the app is on, and the group membership behind it. Shared by every design.
const HOST_NOTICE_MS = 5000

export function useAppSession() {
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

  return {
    screen,
    setScreen,
    activeGroup,
    activeMemberId,
    isHost,
    showHostNotice,
    removedFromGroup,
    handleCreateGroup,
    handleJoinGroup,
    handleLeaveLobby,
    handleStartSwiping,
    handleAllFinished,
    handleQuickResult,
    handlePlayAgain,
  }
}
