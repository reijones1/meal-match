import { useEffect, useRef, useState } from 'react'
import { checkIn, createGroup, fetchGroup, joinGroupByCode, leaveGroup, resetGroupRound, stepAwayBeacon } from '../../lib/groups'
import { fetchGroupTally } from '../../lib/groupTallies'
import { clearInviteFromAddress, readInviteCode } from '../../lib/invite'
import { keepTrying } from '../../lib/keepTrying'
import { clearSession, readSession, readSolo, saveSession, screenToReturnTo } from '../../lib/savedSession'
import { supabase } from '../../lib/supabase'
import { addExtraStep, useBackButton } from './useBackButton'
import { useCatchUp } from './useCatchUp'

// Which screen the app is on, and the group membership behind it. Shared by every design.
const HOST_NOTICE_MS = 5000
// How often each person in a group says they're still there (see checkIn). Someone who closes their
// tab is removed by the first of these more than 15 seconds later.
const CHECK_IN_MS = 6000
// One check-in that hangs must not cost the next one too: someone the database hasn't heard from for 20
// seconds counts as quiet, and the others may carry on without them (see useQuietPeople).
const CHECK_IN_STUCK_MS = 5000
// How long a refresh waits to get back into the group before showing the home page instead.
const RETURN_TIMEOUT_MS = 15000

// After a refresh: who and where this person is now, or null if they're not in the group any more
// or it couldn't be reached in time.
async function findWayBack({ group, memberId, screen }, signal) {
  let place = null
  await keepTrying(
    async () => {
      const [membership, groupRow, tally] = await Promise.all([checkIn(memberId), fetchGroup(group.id), fetchGroupTally(group.id)])
      if (!membership || !groupRow) {
        clearSession()
        return 'stop'
      }
      place = {
        isHost: membership.isHost,
        screen: screenToReturnTo(screen, { roundStarted: groupRow.round_started, hasResult: Boolean(tally) }),
      }
      return 'done'
    },
    { signal },
  )
  return place
}

export function useAppSession() {
  // The code from an invite link, until they've joined or gone back.
  const [inviteCode, setInviteCode] = useState(() => readInviteCode())
  // The group this tab was in before a refresh, if any. A link to a different group comes first.
  const [saved] = useState(() => {
    const last = readSession()
    return inviteCode && last?.group.room_code !== inviteCode ? null : last
  })
  const [returning, setReturning] = useState(saved !== null)
  // home | help | create | join | lobby | swipe | results | solo
  const [screen, setScreen] = useState(() => (inviteCode ? 'join' : !saved && readSolo() ? 'solo' : 'home'))
  const [activeGroup, setActiveGroup] = useState(null)
  const [activeMemberId, setActiveMemberId] = useState(null)
  const [isHost, setIsHost] = useState(false)
  const [hostNotice, setHostNotice] = useState(null) // 'gained' or 'lost', for a few seconds after hosting changes
  const [removedFromGroup, setRemovedFromGroup] = useState(false)
  const [askingToLeave, setAskingToLeave] = useState(false) // after pressing Back in a group
  const [seenTallyId, setSeenTallyId] = useState(undefined) // the last result seen here, for the lobby
  const screenRef = useRef(screen)
  const isHostRef = useRef(isHost)
  const memberIdRef = useRef(activeMemberId)
  const steppedAwayRef = useRef(false) // from the page going away until it's shown again, if it is

  useEffect(() => {
    screenRef.current = screen
    isHostRef.current = isHost
    memberIdRef.current = activeMemberId
  }, [screen, isHost, activeMemberId])

  useEffect(() => {
    if (!saved) return undefined
    let cancelled = false
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), RETURN_TIMEOUT_MS)
    findWayBack(saved, controller.signal).then((place) => {
      if (cancelled) return
      if (place) {
        forgetInvite()
        setActiveGroup(saved.group)
        setActiveMemberId(saved.memberId)
        setIsHost(place.isHost)
        setScreen(place.screen)
      }
      setReturning(false)
    })
    return () => {
      cancelled = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [saved])

  // Opening a link while the app is already open in this tab only changes the end of the address, so
  // the page doesn't load again. Someone who is in a group stays where they are.
  useEffect(() => {
    function handleHashChange() {
      const code = readInviteCode()
      if (!code) return
      if (memberIdRef.current) {
        clearInviteFromAddress()
      } else {
        setInviteCode(code)
        setScreen('join')
      }
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  // Forgotten again in handleLeaveLobby, which every way out of a group goes through.
  useEffect(() => {
    if (activeGroup && activeMemberId) saveSession({ group: activeGroup, memberId: activeMemberId, screen })
  }, [activeGroup, activeMemberId, screen])

  // Hosting is gained when the host leaves, or when this phone takes over from a host whose phone went
  // quiet (see useQuietPeople). It is only ever lost that second way.
  function setHosting(hosting) {
    if (isHostRef.current === hosting) return
    isHostRef.current = hosting
    setIsHost(hosting)
    setHostNotice(hosting ? 'gained' : 'lost')
  }

  // Besides saying this person is still here, the answer covers a missed change of host or a missed
  // removal (the lobby has its own message for that one).
  const confirmMembership = useCatchUp(
    async (signal) => {
      if (!activeMemberId || steppedAwayRef.current) return
      const wasHost = isHostRef.current
      const membership = await checkIn(activeMemberId)
      if (signal.aborted || memberIdRef.current !== activeMemberId) return
      // If hosting changed while this was on its way, the live update is the newer news.
      if (membership && isHostRef.current === wasHost) setHosting(membership.isHost)
      if (!membership && (screenRef.current === 'swipe' || screenRef.current === 'results')) setRemovedFromGroup(true)
    },
    { everyMs: activeMemberId ? CHECK_IN_MS : null, stuckMs: CHECK_IN_STUCK_MS },
  )

  // The page is being refreshed or closed. It isn't guaranteed to run (browsers don't promise unload
  // handlers fire), so the Leave buttons are the reliable way out. A page the browser kept and shows
  // again (the Back button) checks back in.
  useEffect(() => {
    if (!activeMemberId) return undefined
    confirmMembership() // straight away, so stepAwayBeacon knows early if the database is an older one
    function handlePageHide() {
      steppedAwayRef.current = true
      stepAwayBeacon(activeMemberId)
    }
    function handlePageShow() {
      steppedAwayRef.current = false
      confirmMembership()
    }
    window.addEventListener('pagehide', handlePageHide)
    window.addEventListener('pageshow', handlePageShow)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      window.removeEventListener('pageshow', handlePageShow)
    }
  }, [activeMemberId, confirmMembership])

  // The database passes host status on when the host leaves or goes quiet. Listening here covers every
  // group screen, so whoever takes over can carry on from wherever they are.
  useEffect(() => {
    if (!activeMemberId) return
    const channel = supabase
      .channel(`member_${activeMemberId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'group_members', filter: `id=eq.${activeMemberId}` },
        (payload) => {
          if ('is_host' in payload.new) setHosting(payload.new.is_host)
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
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') confirmMembership()
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [activeMemberId, confirmMembership])

  useEffect(() => {
    if (!hostNotice) return
    const timer = setTimeout(() => setHostNotice(null), HOST_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [hostNotice])

  function forgetInvite() {
    setInviteCode(null)
    clearInviteFromAddress()
  }

  function handleBackFromJoin() {
    forgetInvite()
    setScreen('home')
  }

  function enterLobby({ group, memberId, isHost: memberIsHost }) {
    forgetInvite()
    setRemovedFromGroup(false)
    setSeenTallyId(undefined)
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

  // The phone's Back button. In a group it asks first, because leaving can't be undone once a round has
  // started. Pressing Back again closes the question.
  function handleBack() {
    if (activeMemberId && !removedFromGroup) {
      addExtraStep()
      setAskingToLeave((asking) => !asking)
    } else if (activeMemberId) {
      handleLeaveLobby()
    } else if (screen === 'join') {
      handleBackFromJoin()
    } else {
      setScreen('home')
    }
  }
  useBackButton({ screen: returning ? null : screen, onBack: handleBack })

  function handleLeaveAfterBack() {
    // Best-effort: this phone goes home either way, and stops checking in, so the group moves on.
    leaveGroup(activeMemberId).catch((err) => console.error('Could not remove group_members row:', err))
    handleLeaveLobby()
  }

  function handleLeaveLobby() {
    clearSession()
    setAskingToLeave(false)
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

  function handlePlayAgain(tallyId) {
    // Keep activeGroup/activeMemberId/isHost intact — we're still the same member of
    // the same group, just heading back to the lobby for another round. Only the host can
    // reopen the join screen; everyone else just goes back and waits. Best-effort, since
    // nothing on this screen depends on it having landed.
    if (isHost) {
      resetGroupRound(activeGroup.id).catch((err) => console.error('Could not reopen the group for new joins:', err))
    }
    setSeenTallyId(tallyId)
    setScreen('lobby')
  }

  return {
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
    handleStay: () => setAskingToLeave(false),
    handleLeaveAfterBack,
    handleBackFromJoin,
    handleCreateGroup,
    handleJoinGroup,
    handleLeaveLobby,
    handleStartSwiping,
    handleAllFinished,
    handleQuickResult,
    handlePlayAgain,
  }
}
