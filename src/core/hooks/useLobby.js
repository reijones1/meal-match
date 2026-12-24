import { useEffect, useRef, useState } from 'react'
import { cuisines } from '../../data/cuisines'
import { fetchGroup, fetchGroupMembers, leaveGroup, startSwipeSession } from '../../lib/groups'
import { fetchGroupSessionResults, recordSessionResult } from '../../lib/sessionResults'
import { clearGroupTally, createGroupTally, fetchGroupTally } from '../../lib/groupTallies'
import { clearGroupRestaurantResults } from '../../lib/groupRestaurantResults'
import { unlessSame } from '../../lib/catchUp'
import { friendlyMessage } from '../../lib/friendlyMessage'
import { buildDeck, CARD_TYPES, GROUP_DEFAULT_SETTINGS, normalizeSettings } from '../../lib/deck'
import { chooseVisibleMoods, moodCardsFor, rememberOffCuisines, rememberStep2Size } from '../../lib/moodDeck'
import { peekNearbyChecker } from '../../lib/nearbyCuisines'
import { useCatchUp, WAITING_MS } from './useCatchUp'
import { useLobbyNearby } from './useLobbyNearby'
import { supabase } from '../../lib/supabase'
import { getTravelPreference } from '../../lib/travelPreference'

const MAX_HISTORY_ITEMS = 5
// How long Start swiping waits for the nearby checks before using all six moods.
const CHECK_WAIT_MS = 4000

export function useLobby({ group, memberId, isHost, seenTallyId, onLeave, onStart, onQuickResult }) {
  const [members, setMembers] = useState([])
  const [membersStatus, setMembersStatus] = useState('loading') // loading | ready | error
  const [membersError, setMembersError] = useState('')

  const memberIdRef = useRef(memberId)
  // The last round and its result, as they were when this person got to the lobby: undefined until
  // looked up. After "Play again", a member can get back here before the host does, while both are
  // still there. Remembering them means only a new round or a new quick pick moves anyone on. The
  // result they've just seen is known from the start, because live news of it can arrive late.
  const startedAtRef = useRef(undefined)
  const tallyIdRef = useRef(seenTallyId)
  const memberChangesRef = useRef(0)
  const [leaving, setLeaving] = useState(false)
  // Whether there's a result this person can go back to. Without it, a guest who taps "Play again" while the others
  // are still voting on a restaurant is stuck here and never sees where they're going.
  const [canSeeResult, setCanSeeResult] = useState(Boolean(seenTallyId))

  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')

  const [history, setHistory] = useState([]) // [{ cuisine, count }], most frequent first
  const [quickPicking, setQuickPicking] = useState(false)
  const [quickPickError, setQuickPickError] = useState('')

  const [kickingId, setKickingId] = useState(null)
  const [kickError, setKickError] = useState('')
  const [kickedOut, setKickedOut] = useState(false)

  const [settings, setSettings] = useState(GROUP_DEFAULT_SETTINGS)
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Reads what the live updates below would have said, in case any were missed: someone waiting here
  // must not be left behind when the round starts.
  const catchUp = useCatchUp(
    async (signal) => {
      const changes = memberChangesRef.current
      const [row, tally, people] = await Promise.all([fetchGroup(group.id), fetchGroupTally(group.id), fetchGroupMembers(group.id)])
      if (signal.aborted) return
      if (!people.some((m) => m.id === memberId)) {
        setKickedOut(true)
        return
      }
      // If someone joined or left while this was on its way, the live update is the newer news.
      if (memberChangesRef.current === changes) {
        setMembers(unlessSame(people))
        setMembersStatus('ready')
      }

      if (startedAtRef.current === undefined) {
        startedAtRef.current = row?.started_at ?? null
        tallyIdRef.current ??= tally?.id ?? null
      }
      // Someone who joined after the round ended (it's reopened by then) never had this result.
      setCanSeeResult(Boolean(tally) && (Boolean(row?.round_started) || tally.id === seenTallyId))
      // A round with no result yet is being played right now, whenever it started.
      const beingPlayed = row?.round_started && !tally
      if (beingPlayed || (row?.started_at && row.started_at !== startedAtRef.current)) {
        onStart(memberId)
      } else if (tally && tally.id !== tallyIdRef.current) {
        onQuickResult(memberId)
      }
    },
    { everyMs: WAITING_MS },
  )

  useEffect(() => {
    catchUp()
  }, [catchUp])

  // Only the host needs this — it's just for the quick-pick shortcuts below.
  useEffect(() => {
    if (!isHost) return
    let cancelled = false

    fetchGroupSessionResults(group.id)
      .then((rows) => {
        if (cancelled) return

        const counts = {}
        const mostRecentDecidedAt = {}
        for (const row of rows) {
          counts[row.winning_cuisine] = (counts[row.winning_cuisine] ?? 0) + 1
          if (!mostRecentDecidedAt[row.winning_cuisine]) {
            mostRecentDecidedAt[row.winning_cuisine] = row.decided_at // rows are already newest-first
          }
        }

        const ranked = Object.keys(counts)
          .map((name) => ({
            cuisine: cuisines.find((c) => c.name === name),
            count: counts[name],
            mostRecent: mostRecentDecidedAt[name],
          }))
          .filter((entry) => entry.cuisine) // drop anything that doesn't match the current list
          .sort((a, b) => b.count - a.count || new Date(b.mostRecent) - new Date(a.mostRecent))
          .slice(0, MAX_HISTORY_ITEMS)

        setHistory(ranked)
      })
      .catch((err) => console.error('Could not load group history:', err))
  }, [group.id, isHost])

  useLobbyNearby({ groupId: group.id, isHost, members })

  async function loadMembers() {
    setMembersStatus('loading')
    try {
      const data = await fetchGroupMembers(group.id)
      setMembers(data)
      setMembersStatus('ready')
    } catch (err) {
      setMembersError(friendlyMessage(err, 'Could not load group members.'))
      setMembersStatus('error')
    }
  }

  useEffect(() => {
    loadMembers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id])

  // Live-update the member list as people join or leave, and move everyone to the swipe
  // deck together once anyone starts the session.
  useEffect(() => {
    const channel = supabase
      .channel(`group_members_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_members', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] group_members INSERT received:', payload.new)
          memberChangesRef.current += 1
          setMembers((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]))
        },
      )
      .on(
        // Fires when host status passes to someone else, so the "(host)" label stays right.
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'group_members', filter: `group_id=eq.${group.id}` },
        (payload) => {
          memberChangesRef.current += 1
          setMembers((prev) => prev.map((m) => (m.id === payload.new.id ? { ...m, ...payload.new } : m)))
        },
      )
      .on(
        // DELETE events can't be filtered server-side when RLS is on — Postgres only
        // exposes the primary key in the old record (Realtime strips everything else so
        // it can't leak data an RLS policy wouldn't otherwise allow reading). So this
        // listens to every group_members delete and filters client-side by checking the
        // deleted id against who we already know is in *our* group.
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'group_members' },
        (payload) => {
          console.log('[realtime] group_members DELETE received:', payload.old)
          memberChangesRef.current += 1
          setMembers((prev) => prev.filter((m) => m.id !== payload.old.id))
          if (memberIdRef.current && payload.old.id === memberIdRef.current) {
            setKickedOut(true)
          }
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] subscription status:', status, err ?? '')
        if (status === 'SUBSCRIBED') catchUp()
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, catchUp])

  // Separate channel: watches the group row itself so that whoever DIDN'T click "Start
  // swiping" still gets moved to the swipe deck the moment someone else does. Also
  // watches for a quick-pick decision landing directly in group_tallies, which skips
  // the swipe deck entirely and sends everyone straight to the results screen.
  useEffect(() => {
    const channel = supabase
      .channel(`groups_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] groups UPDATE received:', payload.new)
          if (startedAtRef.current === undefined) {
            catchUp() // too early to tell a new round from a change to the last one
          } else if (payload.new.started_at && payload.new.started_at !== startedAtRef.current) {
            onStart(memberIdRef.current)
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_tallies', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] group_tallies INSERT received (quick pick):', payload.new)
          if (memberIdRef.current && payload.new.id !== tallyIdRef.current) {
            onQuickResult(memberIdRef.current)
          }
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] groups subscription status:', status, err ?? '')
        if (status === 'SUBSCRIBED') catchUp()
      })

    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id])

  async function handleLeaveGroup() {
    setLeaving(true)
    try {
      if (memberId) {
        await leaveGroup(memberId)
      }
    } catch (err) {
      console.error('Could not remove group_members row on leave:', err)
      // Still let the user leave the screen even if the cleanup call failed.
    } finally {
      onLeave()
    }
  }

  async function handleKickMember(targetMemberId) {
    setKickingId(targetMemberId)
    setKickError('')
    try {
      await leaveGroup(targetMemberId)
      // The group_members DELETE broadcast above removes them from `members` for
      // everyone, including the person who got kicked — no local update needed here.
    } catch (err) {
      setKickError(friendlyMessage(err, 'Could not remove that member. Please try again.'))
    } finally {
      setKickingId(null)
    }
  }

  async function handleStartSwiping() {
    setStarting(true)
    setStartError('')
    try {
      // Resolve the deck once, here, and store the exact result — if every member's
      // client independently re-sampled from settings instead, a deck size smaller than
      // the pool could give different members different subsets to vote on.
      const deckSettings = normalizeSettings(settings)
      if (deckSettings.cardType === CARD_TYPES.DISHES) {
        // Dishes (switched off for now) stay a single deck.
        const deck = await buildDeck(deckSettings)
        if (deck.length === 0) {
          setStartError('No cards are available right now. Please try again.')
          setStarting(false)
          return
        }
        await startSwipeSession(group.id, {
          cardType: deckSettings.cardType,
          reactionsEnabled: false, // dishes stay plain yes or no
          deckItemNames: deck.map((item) => item.name),
          // LAB ONLY: the travel mode picked on Home (design 4), if one was picked.
          travelMode: getTravelPreference() ?? undefined,
        })
      } else {
        // Step 1 is the six moods (fewer if a mood has too few places nearby). The size setting
        // is for step 2, which the host's app builds once everyone has swiped; remember it.
        rememberStep2Size(deckSettings.deckSize)
        rememberOffCuisines(deckSettings.offCuisines)
        const checker = peekNearbyChecker(group.id)
        if (checker) await Promise.race([checker.ready, new Promise((resolve) => setTimeout(resolve, CHECK_WAIT_MS))])
        const moodIds = chooseVisibleMoods(checker?.usable ? (id) => checker.qualifyingCount(id) : null, {
          offMoods: deckSettings.offMoods,
          offCuisines: deckSettings.offCuisines,
        })
        await startSwipeSession(group.id, {
          cardType: CARD_TYPES.CUISINES,
          deckItemNames: moodCardsFor(moodIds).map((card) => card.name),
          deckStage: 'moods',
          reactionsEnabled: deckSettings.reactionsOn,
          travelMode: getTravelPreference() ?? undefined,
        })
      }
      // Everyone else moves on once the `groups` UPDATE broadcasts; do it immediately
      // for the clicker too rather than waiting on our own round-trip.
      onStart(memberId)
    } catch (err) {
      setStartError(friendlyMessage(err, 'Could not start the swipe session. Please try again.'))
      setStarting(false)
    }
  }

  async function handleQuickPick(cuisineName) {
    setQuickPicking(true)
    setQuickPickError('')
    try {
      await clearGroupTally(group.id)
      // The last round's restaurants have to go first: the host's app only searches when no list is saved,
      // and saving the new result is what sends everyone to see it.
      await clearGroupRestaurantResults(group.id)
      await createGroupTally(group.id, [cuisineName], cuisineName)
      await recordSessionResult(group.id, cuisineName)
      // Same pattern as "Start swiping": everyone else moves on via the group_tallies
      // INSERT broadcast above; do it immediately here too rather than waiting on it.
      onQuickResult(memberId)
    } catch (err) {
      setQuickPickError(friendlyMessage(err, 'Could not use that pick. Please try again.'))
      setQuickPicking(false)
    }
  }

  return {
    members,
    membersStatus,
    membersError,
    leaving,
    starting,
    startError,
    history,
    quickPicking,
    quickPickError,
    kickingId,
    kickError,
    kickedOut,
    settings,
    setSettings,
    settingsOpen,
    setSettingsOpen,
    loadMembers,
    handleLeaveGroup,
    handleKickMember,
    handleStartSwiping,
    handleQuickPick,
    canSeeResult,
    handleSeeResult: () => onQuickResult(memberId),
  }
}
