import { useEffect, useRef, useState } from 'react'
import { unlessSame } from '../../lib/catchUp'
import { CARD_TYPES, resolveDeckItems } from '../../lib/deck'
import { friendlyMessage } from '../../lib/friendlyMessage'
import { DEFAULT_RADIUS_MILES, fetchGroup, fetchGroupMembers, fetchGroupMembersWithLocations, leaveGroup } from '../../lib/groups'
import { keepTrying } from '../../lib/keepTrying'
import { fetchGroupSwipes } from '../../lib/swipes'
import { recordSessionResult } from '../../lib/sessionResults'
import {
  computeMajorityResult,
  countYeses,
  createGroupTally,
  fetchGroupTally,
  laterTally,
  narrowCandidates,
  narrowTally,
  rankCuisines,
  resolveGroupTally,
  skipRematch,
} from '../../lib/groupTallies'
import { computeTiebreakPreview } from '../../lib/groupRestaurantResults'
import { chooseTiedToShow, MAX_TIED_CUISINES, tallyVotes } from '../../lib/tiebreak'
import { fetchTiebreakPreviews, fetchTiebreakVotes, recordTiebreakVote, saveTiebreakPreview } from '../../lib/tiebreakData'
import { supabase } from '../../lib/supabase'
import { useDesign } from '../designContext'
import { useCatchUp, WAITING_MS } from './useCatchUp'
import { usePlaceVote } from './usePlaceVote'
import { useQuietPeople } from './useQuietPeople'

// Once there's a result nobody is waiting on the vote, only for the host to start another round.
const SETTLED_MS = 15000
const ALREADY_SAVED = '23505'

export function useGroupResult({ group, memberId, isHost, onLeave, onPlayAgain, onStart }) {
  // The shared record every screen renders from — never derived locally except by
  // the host, whose one job is to compute it once and write it here.
  const [tally, setTallyState] = useState(null)
  const setTally = (row) => setTallyState((known) => laterTally(known, row))
  const [groupRow, setGroupRow] = useState(null)
  const [resolvedItems, setResolvedItems] = useState(null)
  const [memberIds, setMemberIds] = useState(null)
  const totalMembers = memberIds ? memberIds.length : null
  const [loading, setLoading] = useState(true)
  const [deciding, setDeciding] = useState(false)
  const [decideError, setDecideError] = useState('')
  const [skipError, setSkipError] = useState('')
  const hostComputedRef = useRef(false)
  const tallyRef = useRef(null) // the tally on screen
  useEffect(() => {
    tallyRef.current = tally
  }, [tally])
  // Aborted when this screen goes, so nothing it was still trying to save carries on afterwards.
  const goneRef = useRef(null)
  useEffect(() => {
    const controller = new AbortController()
    goneRef.current = controller.signal
    return () => {
      controller.abort()
      hostComputedRef.current = false
      resolvingRef.current = false
    }
  }, [])

  // The restaurant head-to-head after a draw: a preview of each tied cuisine's restaurants (written
  // by the host's app), and everyone's vote. Only designs with a HeadToHead screen get it; others
  // just offer the host's pick, so no searches are paid for there.
  const { screens } = useDesign()
  const supportsHeadToHead = Boolean(screens.HeadToHead)
  const [previews, setPreviews] = useState([])
  const [previewsLoaded, setPreviewsLoaded] = useState(false) // whether the saved ones have been read
  const [votes, setVotes] = useState([])
  const [previewError, setPreviewError] = useState('')
  const [previewAttempt, setPreviewAttempt] = useState(0)
  const [voting, setVoting] = useState(false)
  const [voteError, setVoteError] = useState('')
  const previewingRef = useRef(false)
  const resolvingRef = useRef(false)
  const tiedCountRef = useRef(null)
  const savedPreviewsRef = useRef(new Set()) // cuisines this browser has already saved a preview for
  const startedAtRef = useRef(undefined)
  const loadHeadToHeadRef = useRef(null) // reads the previews and votes again, once there's a tally

  const cardType = groupRow?.card_type || CARD_TYPES.CUISINES

  // Reads whatever's already there — covers a client mounting after the tally (or even the final
  // decision) was already written by someone else. Also needed: which pool (cuisines or dishes) this
  // round used, to resolve names back into full items, and who's in the group, for the majority
  // check. Runs again whenever a live update may have been missed.
  async function load(signal) {
    const [tallyRow, groupData, people] = await Promise.all([fetchGroupTally(group.id), fetchGroup(group.id), fetchGroupMembers(group.id)])
    if (signal.aborted) return
    if (startedAtRef.current === undefined) startedAtRef.current = groupData?.started_at
    // Step 1 never ends in a result. If the group is on it, this screen took so long to load that the
    // next round is already waiting for this person's votes.
    const onStep1 = groupData?.round_started && groupData.deck_stage === 'moods' && !tallyRow
    if (onStep1 || (groupData?.started_at && groupData.started_at !== startedAtRef.current)) {
      onStart(memberId) // the host has started another round
      return
    }
    setTally(tallyRow)
    // Kept as first read: what this screen uses from it stays the same for the whole round.
    setGroupRow((prev) => prev ?? groupData)
    setMemberIds(unlessSame(people.map((m) => m.id)))
    setLoading(false)
  }

  const settled = Boolean(tally && (tally.winning_cuisine || tally.candidate_cuisines.length === 0))
  const catchUp = useCatchUp(
    async (signal) => {
      await load(signal)
      if (!settled && !signal.aborted) await loadHeadToHeadRef.current?.()
    },
    { everyMs: settled ? SETTLED_MS : WAITING_MS },
  )

  useEffect(() => {
    load(goneRef.current).catch((err) => {
      console.error('Could not load the results, will try again:', err)
    })
    // Only on arrival: catchUp covers the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id])

  // Someone who leaves mid-vote drops out of the count (DELETE events can't be filtered by
  // group, so this checks the id against who's in this group).
  useEffect(() => {
    const channel = supabase
      .channel(`results_members_${group.id}`)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'group_members' }, (payload) => {
        setMemberIds((prev) => (prev && prev.includes(payload.old.id) ? prev.filter((id) => id !== payload.old.id) : prev))
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') catchUp()
      })
    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, catchUp])

  // Every screen transition (swiping done -> draw/tie-break -> final winner) comes from
  // this one subscription reacting to the shared row, never from local computation.
  useEffect(() => {
    const channel = supabase
      .channel(`group_tallies_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_tallies', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] group_tallies INSERT received:', payload.new)
          setTally(payload.new)
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'group_tallies', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] group_tallies UPDATE received:', payload.new)
          setTally(payload.new)
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] group_tallies subscription status:', status, err ?? '')
        if (status === 'SUBSCRIBED') catchUp()
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, catchUp])

  // Mirrors LobbyScreen's own "groups started_at changed" subscription — the host
  // breaking the tie updates the same column the same way a fresh "Start swiping" does,
  // so everyone sitting on this results screen gets moved to the rematch round the same way.
  // Comparing against the round we're already in matters: every change to the group's search
  // settings is a `groups` UPDATE too, and those must not send people back to swiping.
  useEffect(() => {
    const channel = supabase
      .channel(`groups_results_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] groups UPDATE received (rematch):', payload.new)
          if (startedAtRef.current === undefined) catchUp() // too early to tell a new round from this one
          else if (payload.new.started_at && payload.new.started_at !== startedAtRef.current) onStart(memberId)
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] groups (results) subscription status:', status, err ?? '')
        if (status === 'SUBSCRIBED') catchUp()
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, memberId, onStart, catchUp])

  // Resolve the tally's candidate names into full items (with emoji/description) against
  // whichever pool this round actually used — cuisines and dishes share names with no
  // relation to each other, so this can't be assumed, it has to look at card_type.
  useEffect(() => {
    if (!tally || !groupRow) return
    if (tally.candidate_cuisines.length === 0) {
      setResolvedItems([])
      return
    }
    let cancelled = false
    resolveDeckItems(cardType, tally.candidate_cuisines)
      .then((items) => {
        if (!cancelled) setResolvedItems(items)
      })
      .catch((err) => console.error('Could not resolve result items:', err))
    return () => {
      cancelled = true
    }
  }, [tally, groupRow, cardType])

  // Only the host computes the tally from raw swipes and writes it. Non-host clients
  // never run this — they only ever render whatever the row above contains.
  useEffect(() => {
    if (!isHost || loading || tally || !groupRow || hostComputedRef.current || totalMembers == null) return
    hostComputedRef.current = true
    const gone = goneRef.current

    // Everyone is looking at "Counting the votes…" until this is saved, so it keeps trying.
    let winner = null
    keepTrying(
      async () => {
        if (tallyRef.current) return 'stop' // someone else's app has saved it meanwhile
        const rows = await fetchGroupSwipes(group.id)
        const { topNames, winningCuisine } = computeMajorityResult(rows, totalMembers, groupRow.deck_items)
        const row = await createGroupTally(group.id, topNames, winningCuisine)
        if (gone.aborted) return 'stop'
        winner = winningCuisine
        setTally(row)
        return 'done'
      },
      { signal: gone },
    ).then((saved) => {
      if (saved && winner) addToHistory(winner)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, loading, tally, group.id, totalMembers, groupRow])

  // The lobby's shortcuts to past winners. Nothing waits for it, so it's only tried once.
  function addToHistory(cuisineName) {
    recordSessionResult(group.id, cuisineName).catch((err) => console.error('Could not add the result to the history:', err))
  }

  async function handleDecide(cuisine) {
    setDeciding(true)
    setDecideError('')
    try {
      const row = await resolveGroupTally(group.id, cuisine.name)
      setTally(row)
      await recordSessionResult(group.id, cuisine.name)
    } catch (err) {
      setDecideError(friendlyMessage(err, 'Could not save the result. Please try again.'))
    } finally {
      setDeciding(false)
    }
  }

  // "Skip and decide now": no head-to-head vote, straight to the host choosing. (Designs without a
  // head-to-head screen still call this handleBreakTie, from their old "start a rematch" button.)
  async function handleSkipRematch() {
    setSkipError('')
    try {
      const row = await skipRematch(group.id)
      setTally(row)
    } catch (err) {
      setSkipError(friendlyMessage(err, 'Could not skip. Please try again.'))
    }
  }

  async function handleBackHome() {
    try {
      if (memberId) await leaveGroup(memberId)
    } catch (err) {
      console.error('Could not remove group_members row:', err)
    } finally {
      onLeave()
    }
  }

  // ---- Restaurant head-to-head (a draw) ----

  const candidates = tally?.candidate_cuisines ?? []
  const inDraw = Boolean(tally && groupRow && !tally.winning_cuisine && candidates.length > 1 && !groupRow.is_rematch && !tally.skip_rematch)

  // Previews and votes: catch up on what's already there, then listen.
  useEffect(() => {
    if (!supportsHeadToHead || !tally) return undefined
    let cancelled = false
    // Fetched once now and again when the live channel is confirmed: anything saved between the
    // first fetch and the subscription starting would otherwise never arrive (a missed vote would
    // leave the host waiting for it for good). catchUp runs it too, while the vote is open.
    function load() {
      return Promise.all([fetchTiebreakPreviews(group.id), fetchTiebreakVotes(group.id)])
        .then(([previewRows, voteRows]) => {
          if (cancelled) return
          setPreviews((prev) => unlessSame([...prev.filter((p) => !previewRows.some((r) => r.cuisine_name === p.cuisine_name)), ...previewRows])(prev))
          setVotes((prev) => unlessSame([...prev.filter((v) => !voteRows.some((r) => r.member_id === v.member_id)), ...voteRows])(prev))
          setPreviewsLoaded(true)
        })
        .catch((err) => console.error('Could not load the head-to-head:', err))
    }
    loadHeadToHeadRef.current = load
    load()

    const upsertPreview = (row) => setPreviews((prev) => [...prev.filter((p) => p.cuisine_name !== row.cuisine_name), row])
    const channel = supabase
      .channel(`tiebreak_${group.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tiebreak_previews', filter: `group_id=eq.${group.id}` }, (payload) => upsertPreview(payload.new))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tiebreak_previews', filter: `group_id=eq.${group.id}` }, (payload) => upsertPreview(payload.new))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tiebreak_votes', filter: `group_id=eq.${group.id}` }, (payload) =>
        setVotes((prev) => (prev.some((v) => v.member_id === payload.new.member_id) ? prev : [...prev, payload.new])),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') load()
      })
    return () => {
      cancelled = true
      loadHeadToHeadRef.current = null
      supabase.removeChannel(channel)
    }
    // Only needs to start once the tally exists; later changes arrive through the channel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id, supportsHeadToHead, Boolean(tally)])

  // Host only: more than 4 tied means only 4, chosen at random, go forward; then one search per
  // tied cuisine, saved for everyone. A search that fails is saved as an empty preview so the
  // cuisine can still be voted for. Waits to see which are already saved, so a host who refreshes
  // doesn't pay for the same searches twice.
  useEffect(() => {
    if (!isHost || !supportsHeadToHead || !inDraw || !previewsLoaded || previewingRef.current) return
    const missing = candidates.filter((name) => !savedPreviewsRef.current.has(name) && !previews.some((p) => p.cuisine_name === name))
    if (missing.length === 0) return
    previewingRef.current = true

    async function run() {
      try {
        let names = candidates
        if (names.length > MAX_TIED_CUISINES) {
          const { shown, totalTied } = chooseTiedToShow(names)
          tiedCountRef.current = totalTied
          const row = await narrowCandidates(group.id, shown)
          setTally(row)
          names = shown
        }
        const tiedCount = tiedCountRef.current ?? names.length
        const members = await fetchGroupMembersWithLocations(group.id)
        const todo = names.filter((name) => !savedPreviewsRef.current.has(name) && !previews.some((p) => p.cuisine_name === name))
        await Promise.all(
          todo.map(async (cuisineName) => {
            let preview
            try {
              preview = await computeTiebreakPreview({
                cuisineName,
                groupRow,
                members,
                travelMode: groupRow.travel_mode ?? 'WALKING',
                radiusMiles: groupRow.radius_miles ?? DEFAULT_RADIUS_MILES,
                tiedCount,
              })
            } catch (err) {
              console.warn(`No restaurant preview for ${cuisineName}:`, err.message)
              preview = { cuisine_name: cuisineName, status: 'error', tied_count: tiedCount }
            }
            await saveTiebreakPreview(group.id, preview)
            savedPreviewsRef.current.add(cuisineName)
          }),
        )
        setPreviewError('')
      } catch (err) {
        setPreviewError(friendlyMessage(err, 'Could not load the restaurants. Please try again.'))
      } finally {
        previewingRef.current = false
      }
    }
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, supportsHeadToHead, inDraw, previewsLoaded, candidates.join('|'), previews.length, previewAttempt])

  const voteTally = tallyVotes(votes, memberIds ?? [])
  const myVote = votes.find((v) => v.member_id === memberId)?.cuisine_name ?? null
  const previewsReady = candidates.length > 0 && candidates.every((name) => previews.some((p) => p.cuisine_name === name))

  // Host only: once everyone still here has voted, a clear leader wins; a tie goes to the host's pick
  // among the cuisines that tied on votes.
  useEffect(() => {
    if (!isHost || !supportsHeadToHead || !inDraw || !previewsReady || !voteTally.allVoted || resolvingRef.current) return
    resolvingRef.current = true
    const gone = goneRef.current
    const leaders = voteTally.leaders.filter((name) => candidates.includes(name))
    const winner = leaders.length === 1 ? leaders[0] : null
    // Everyone has voted and is waiting for this, so it keeps trying too.
    keepTrying(
      async () => {
        const known = tallyRef.current
        if (known?.winning_cuisine || known?.skip_rematch) return 'stop' // settled by whoever is host now
        const row = winner
          ? await resolveGroupTally(group.id, winner)
          : await narrowTally(group.id, leaders.length > 1 ? leaders : candidates)
        if (gone.aborted) return 'stop'
        setTally(row)
        return 'done'
      },
      { signal: gone },
    ).then((saved) => {
      if (saved && winner) addToHistory(winner)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, supportsHeadToHead, inDraw, previewsReady, voteTally.allVoted])

  async function handleVote(cuisineName) {
    if (myVote || voting) return
    setVoting(true)
    setVoteError('')
    try {
      await recordTiebreakVote(group.id, memberId, cuisineName)
      setVotes((prev) => (prev.some((v) => v.member_id === memberId) ? prev : [...prev, { member_id: memberId, cuisine_name: cuisineName }]))
    } catch (err) {
      // Already saved: an earlier tap got through and only the answer was lost. Show that vote.
      if (err.code === ALREADY_SAVED) await loadHeadToHeadRef.current?.()
      else setVoteError(friendlyMessage(err, 'Could not save your vote. Please try again.'))
    } finally {
      setVoting(false)
    }
  }

  function handleRetryPreviews() {
    setPreviewError('')
    setPreviewAttempt((n) => n + 1)
  }

  // Which state the results are in, for the screen to render:
  // loading | none-liked | winner | draw (rematch offered) | tiebreak (host picks).
  const ready = !loading && tally && groupRow && resolvedItems != null
  const winnerItem = ready && tally.winning_cuisine ? resolvedItems.find((item) => item.name === tally.winning_cuisine) : null
  const phase = !ready
    ? 'loading'
    : tally.candidate_cuisines.length === 0
      ? 'none-liked'
      : tally.winning_cuisine
        ? 'winner'
        : !groupRow.is_rematch && !tally.skip_rematch && tally.candidate_cuisines.length > 1
          ? 'draw'
          : 'tiebreak'

  // Once this person has voted in the head-to-head, they're waiting for whoever hasn't. Counting votes,
  // finding the previews, closing the head-to-head and picking after a tie are for the host or their app.
  // (Without a head-to-head screen, a draw is the host's to settle too.)
  const waitingForVotes = supportsHeadToHead && phase === 'draw' && previewsReady && !voteTally.allVoted
  const quiet = useQuietPeople({
    groupId: group.id,
    waitingFor: waitingForVotes && myVote ? memberIds.filter((id) => id !== memberId && !votes.some((v) => v.member_id === id)) : [],
    waitingForHost: !isHost && ((!loading && !tally) || phase === 'tiebreak' || (phase === 'draw' && !waitingForVotes)),
    onGone: (id) => setMemberIds((prev) => prev?.filter((other) => other !== id) ?? prev),
  })

  // Designs without a PlaceVote screen end on the list of restaurants.
  const placeVote = usePlaceVote({ groupId: group.id, active: phase === 'winner' && Boolean(screens.PlaceVote), memberIds })

  // resolvedItems is exactly the tally's candidate pool (the cuisines tied for the lead, or just
  // the winner). Marking them all "liked" lets the result screen's "also in the running" row show
  // the ones that didn't win, with no tracking beyond what group_tallies records.
  const winnerAnswers = {}
  if (resolvedItems) for (const item of resolvedItems) winnerAnswers[item.id] = true

  // Once there's a winner, the other cuisines that got yeses (and weren't vetoed) are listed as
  // runners-up, best first. Worked out from the votes, which everyone in the group can read.
  const [winnerItems, setWinnerItems] = useState(null)
  const [yesCount, setYesCount] = useState(null) // { yes, of }: how many said yes to the winner
  const winnerName = tally?.winning_cuisine ?? null
  useEffect(() => {
    setWinnerItems(null)
    setYesCount(null)
    if (!winnerName || !groupRow) return undefined
    let cancelled = false
    async function load() {
      try {
        const rows = await fetchGroupSwipes(group.id)
        const { ranked } = rankCuisines(rows, groupRow.deck_items)
        // A past winner picked again in the lobby wasn't voted on: the votes still there are from the round before.
        if (!cancelled && groupRow.round_started) setYesCount(countYeses(rows, winnerName, groupRow.deck_items))
        const names = [winnerName, ...ranked.filter((name) => name !== winnerName)]
        const items = await resolveDeckItems(cardType, names)
        if (!cancelled) setWinnerItems(names.map((name) => items.find((item) => item.name === name)).filter(Boolean))
      } catch (err) {
        console.error('Could not work out the runners-up:', err)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [winnerName, groupRow, cardType, group.id])
  if (winnerItems) for (const item of winnerItems) winnerAnswers[item.id] = true

  // "Just pick for us": the same as the host tapping a random one of the tied cuisines.
  function handlePickRandom() {
    handleDecide(resolvedItems[Math.floor(Math.random() * resolvedItems.length)])
  }

  const headToHead = {
    items: [...(resolvedItems ?? [])]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((item) => ({ item, preview: previews.find((p) => p.cuisine_name === item.name) ?? null })),
    voted: voteTally.voted,
    total: voteTally.total,
    myVote,
    tiedCount: Math.max(candidates.length, ...previews.map((p) => p.tied_count ?? 0)),
    travelMode: groupRow?.travel_mode ?? 'WALKING',
    error: (isHost && previewError) || (myVote ? '' : voteError),
    voting,
    quiet,
    handleVote,
    handleRetryPreviews,
  }

  return {
    phase,
    tally,
    groupRow,
    resolvedItems,
    winnerItem,
    winnerAnswers,
    winnerItems,
    yesCount,
    deciding,
    decideError,
    headToHead,
    placeVote,
    // Designs without a head-to-head screen: "Start a rematch round" now means "decide now".
    rematching: false,
    rematchError: skipError,
    handleDecide,
    handlePickRandom,
    handleBreakTie: handleSkipRematch,
    handleSkipRematch,
    handleBackHome,
    onPlayAgain: () => onPlayAgain(tally?.id),
  }
}
