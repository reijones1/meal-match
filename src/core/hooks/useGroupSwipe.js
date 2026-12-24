import { useEffect, useRef, useState } from 'react'
import { moods } from '../../data/moods'
import { startingPointOf } from '../../lib/distance'
import { CARD_TYPES, resolveDeckItems } from '../../lib/deck'
import { DEFAULT_RADIUS_MILES, fetchGroup, fetchGroupMembers, fetchLobbyLocations, startCuisineStage, updateMemberLocation, withLocations } from '../../lib/groups'
import { unlessSame } from '../../lib/catchUp'
import { friendlyMessage } from '../../lib/friendlyMessage'
import { keepTrying } from '../../lib/keepTrying'
import { buildCuisineDeck, chooseKeptMoods, getOffCuisines, getStep2Size, resolveMoodItems } from '../../lib/moodDeck'
import { getNearbyChecker, peekNearbyChecker } from '../../lib/nearbyCuisines'
import { fetchGroupSwipes, REACTIONS, recordSwipe } from '../../lib/swipes'
import { keepLastSwipe, readLastSwipe } from '../../lib/lastSwipe'
import { getCurrentPosition } from '../../lib/geolocation'
import { shuffleBySeed } from '../../lib/shuffle'
import { supabase } from '../../lib/supabase'
import { addVotes, countOtherLikes, hasFinishedDeck, resumeDeck } from '../../lib/votes'
import { useCatchUp, WAITING_MS } from './useCatchUp'
import { useQuietPeople } from './useQuietPeople'

// How long the host's app waits for the nearby checks before building step 2 without them.
const CHECK_WAIT_MS = 6000
// How many times it tries to start step 2 before showing the error and the "Try again" button.
const STEP2_TRIES = 3
const STEP2_TIMEOUT_MS = 20000 // for one try, which includes the wait above

export function useGroupSwipe({ group, memberId, isHost, onAllFinished }) {
  // The host already picked the exact set of items when they started the session (see
  // LobbyScreen's handleStartSwiping) — this just looks up that same set by name and
  // shuffles the *order* locally, so every member votes on the same deck.
  const [deck, setDeck] = useState(null)
  const [deckError, setDeckError] = useState('')
  // True in the one rematch round after a draw, so designs can show which round this is.
  const [isRematch, setIsRematch] = useState(false)
  // Group rounds have two steps: 'moods' (everyone swipes the six moods), then 'cuisines'. null
  // for a single-deck round such as dishes.
  const [stage, setStage] = useState(null)
  const [keptMoodIds, setKeptMoodIds] = useState([])
  const [nearbyFiltered, setNearbyFiltered] = useState(false)
  // Bumped when the host starts step 2, to reload the deck and the votes for the new step.
  const [roundKey, setRoundKey] = useState(0)
  const startedAtRef = useRef(null)
  const [building, setBuilding] = useState(false)
  const [buildError, setBuildError] = useState('')
  const [buildAttempt, setBuildAttempt] = useState(0)
  const buildingRef = useRef(false)
  const allFinishedRef = useRef(false)
  const [index, setIndex] = useState(0)
  const isFinished = deck != null && index >= deck.length

  const [members, setMembers] = useState(null) // who is in the group now; null until loaded
  const totalMembers = members ? members.length : null
  // Everyone's votes this round, as { [memberId]: { [card name]: liked } } (see lib/votes.js).
  const [votes, setVotes] = useState({})
  // True once a vote of this person's has needed trying again this round.
  const [savingTrouble, setSavingTrouble] = useState(false)
  // Aborted when the round changes or this screen goes, so nothing left over from it carries on.
  const roundSignalRef = useRef(null)
  // Each person gets one Craving per round.
  const [cravingUsed, setCravingUsed] = useState(false)
  const [reactionsOn, setReactionsOn] = useState(true) // the host's setting
  // The last swipe, held here until the next one so that it can be undone: the database keeps a vote for good
  // once it's saved. The last card is saved straight away, because the whole group may be waiting for it.
  const heldRef = useRef(null) // { name, liked, reaction }
  const [canUndo, setCanUndo] = useState(false)

  function hold(swipe) {
    heldRef.current = swipe
    setCanUndo(swipe !== null)
    keepLastSwipe(swipe && { ...swipe, memberId, startedAt: startedAtRef.current })
  }

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        // The votes already in are there so that someone who refreshed carries on from their next
        // card. If they can't be read, the cards still appear and the catch-up below brings the votes.
        const [groupRow, voteRows] = await Promise.all([fetchGroup(group.id), fetchGroupSwipes(group.id).catch(() => [])])
        const cardType = groupRow?.card_type || CARD_TYPES.CUISINES
        const names = groupRow?.deck_items ?? []
        const resolved =
          groupRow?.deck_stage === 'moods' ? resolveMoodItems(names) : await resolveDeckItems(cardType, names)
        if (cancelled) return

        startedAtRef.current = groupRow?.started_at ?? null
        setStage(groupRow?.deck_stage ?? null)
        setKeptMoodIds(groupRow?.kept_moods ?? [])
        setNearbyFiltered(Boolean(groupRow?.nearby_filtered))
        setReactionsOn(groupRow?.reactions_enabled !== false)
        setIsRematch(Boolean(groupRow?.is_rematch))
        // Everyone has their own order, and gets the same one again if they refresh.
        const ordered = shuffleBySeed(resolved, `${memberId} ${groupRow?.started_at}`, (item) => item.name)
        // A swipe that was still being held when the page was refreshed.
        const held = readLastSwipe({ memberId, startedAt: startedAtRef.current })
        const heldRows = held && ordered.some((item) => item.name === held.name) ? [{ member_id: memberId, cuisine_name: held.name, liked: held.liked }] : []
        const carryOn = resumeDeck(ordered, addVotes({}, [...voteRows, ...heldRows]), memberId)
        heldRef.current = heldRows.length > 0 ? held : null
        setCanUndo(heldRows.length > 0)
        setVotes((prev) => addVotes(prev, voteRows))
        setCravingUsed(
          heldRef.current?.reaction === REACTIONS.CRAVING ||
            voteRows.some((row) => row.member_id === memberId && row.reaction === REACTIONS.CRAVING),
        )
        setDeck(carryOn.deck)
        setIndex(carryOn.index)
      } catch (err) {
        if (!cancelled) setDeckError(friendlyMessage(err, 'Could not load the deck. Please try again.'))
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [group.id, memberId, roundKey])

  useEffect(() => {
    const controller = new AbortController()
    roundSignalRef.current = controller.signal
    return () => controller.abort()
  }, [group.id, roundKey])

  // The host starting step 2 changes started_at on the group row. Move to the new deck: forget
  // step 1's votes and progress, then reload.
  function moveToRound(startedAt) {
    startedAtRef.current = startedAt
    heldRef.current = null
    setCanUndo(false)
    keepLastSwipe(null)
    setDeck(null)
    setIndex(0)
    setVotes({})
    setCravingUsed(false)
    setSavingTrouble(false)
    setBuilding(false)
    setBuildError('')
    allFinishedRef.current = false
    buildingRef.current = false
    setRoundKey((k) => k + 1)
  }

  // What the live updates below would have said, read from the database, in case any were missed.
  const catchUp = useCatchUp(
    async (signal) => {
      const startedAt = startedAtRef.current // null while the first load is still on its way
      const [groupRow, voteRows, people] = await Promise.all([
        fetchGroup(group.id),
        fetchGroupSwipes(group.id),
        fetchGroupMembers(group.id),
      ])
      if (signal.aborted || (startedAt && startedAtRef.current !== startedAt)) return
      if (startedAt && groupRow?.started_at && groupRow.started_at !== startedAt) {
        moveToRound(groupRow.started_at)
        return
      }
      setVotes((prev) => addVotes(prev, voteRows))
      setMembers(unlessSame(people))
      if (deckError) {
        setDeckError('')
        setRoundKey((k) => k + 1)
      }
      if (buildError) tryStep2Again()
    },
    { everyMs: isFinished ? WAITING_MS : null },
  )

  useEffect(() => {
    const channel = supabase
      .channel(`groups_swipe_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${group.id}` },
        (payload) => {
          const next = payload.new
          if (!startedAtRef.current || !next.started_at || next.started_at === startedAtRef.current) return
          moveToRound(next.started_at)
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') catchUp()
      })
    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, catchUp])

  useEffect(() => {
    fetchGroupMembers(group.id)
      .then(setMembers)
      .catch(() => {
        // The catch-up above loads them too, so this only means they show up a moment later.
      })
  }, [group.id])

  // Shares this device's location alongside voting, the same "just send it" way swipes
  // themselves are recorded — the group restaurant search (once a cuisine wins) needs every
  // participant's location, not just whoever happens to view the results screen first.
  // A denied/unavailable location just leaves this member's lat/lng null; the group search
  // still works from whoever else shared theirs (or the "Adjust search area" panel).
  useEffect(() => {
    getCurrentPosition()
      .then((coords) => updateMemberLocation(memberId, group.id, coords))
      .catch((err) => console.error('Could not share location with the group:', err))
  }, [memberId, group.id])

  useEffect(() => {
    const channel = supabase
      .channel(`swipes_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'swipes', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] swipes INSERT received:', payload.new)
          setVotes((prev) => addVotes(prev, [payload.new]))
        },
      )
      .on(
        // Someone who closes their tab mid-round is removed from the group, so without this
        // everyone else would wait forever for them to finish. DELETE events can't be filtered
        // by group, so this only acts on an id that's in *this* group.
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'group_members' },
        (payload) => {
          const goneId = payload.old.id
          setMembers((prev) => (prev?.some((m) => m.id === goneId) ? prev.filter((m) => m.id !== goneId) : prev))
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] swipes subscription status:', status, err ?? '')
        if (status === 'SUBSCRIBED') catchUp()
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, catchUp])

  // Whether someone has voted on every card. Counted over the people in the group now, so anyone who
  // leaves mid-round drops out of both numbers.
  const hasFinished = (id) => hasFinishedDeck(votes, id, deck)
  const finishedCount = (members ?? []).filter((m) => hasFinished(m.id)).length

  // Once this person has finished, they're waiting for whoever hasn't.
  const waitingFor = isFinished ? (members ?? []).map((m) => m.id).filter((id) => id !== memberId && !hasFinished(id)) : []

  // Every member's client independently derives this from the same realtime-synced
  // swipe data, so there's no separate signal needed here — unlike "start swiping,"
  // this isn't a human decision, it's a fact that becomes true for everyone at once.
  const everyoneDone = deck != null && totalMembers != null && totalMembers > 0 && finishedCount === totalMembers
  useEffect(() => {
    // Finishing step 1 doesn't go to the results: the host builds step 2 below.
    if (everyoneDone && stage !== 'moods' && !allFinishedRef.current) {
      allFinishedRef.current = true
      onAllFinished()
    }
  }, [everyoneDone, stage, onAllFinished])

  const quiet = useQuietPeople({
    groupId: group.id,
    waitingFor,
    waitingForHost: !isHost && stage === 'moods' && everyoneDone, // only the host's app builds step 2
    onGone: (id) => setMembers((prev) => prev?.filter((m) => m.id !== id) ?? prev),
  })

  // Host only: count the mood votes, choose which moods the group keeps, pick step 2's cuisines
  // and start it for everyone. Nobody else computes this, so everyone gets the same deck. If the
  // host leaves meanwhile, whoever becomes host runs it. Fails open: with no search centre, or if
  // Google can't be reached, the deck just isn't filtered by what's nearby.
  useEffect(() => {
    if (!everyoneDone || stage !== 'moods' || !isHost || buildingRef.current) return
    buildingRef.current = true
    const signal = roundSignalRef.current
    setBuilding(true)

    async function buildStep2(thisTry) {
      const [groupRow, rows] = await Promise.all([fetchGroup(group.id), fetchGroupSwipes(group.id)])
      if (thisTry.aborted) return
      // Step 2 is already under way: the last host started it just before leaving, or an earlier try
      // did and only the answer was lost. Starting it again would wipe the votes made since.
      if (groupRow?.started_at && groupRow.started_at !== startedAtRef.current) {
        moveToRound(groupRow.started_at)
        return
      }
      const { kept, others, mixed } = chooseKeptMoods(rows, totalMembers)

      let checker = peekNearbyChecker(group.id)
      if (!checker) {
        // This browser has no checks yet (the host's tab was reloaded, or the host changed).
        const locations = await fetchLobbyLocations(group.id).catch(() => [])
        const center = startingPointOf(withLocations(members, locations))
        if (center) checker = getNearbyChecker(group.id, { center, radiusMiles: DEFAULT_RADIUS_MILES })
      }
      if (checker) await Promise.race([checker.ready, new Promise((resolve) => setTimeout(resolve, CHECK_WAIT_MS))])

      const { deck: cuisineDeck, filtered } = await buildCuisineDeck({
        kept,
        others,
        mixed,
        size: getStep2Size(),
        offCuisines: getOffCuisines(),
        qualifies: checker?.usable ? (cuisine) => checker.qualifies(cuisine) : null,
      })
      if (thisTry.aborted) return
      await startCuisineStage(group.id, {
        deckItemNames: cuisineDeck.map((c) => c.name),
        keptMoods: kept,
        nearbyFiltered: filtered,
        moodNames: groupRow?.deck_items ?? [],
      })
    }

    keepTrying(
      async (thisTry) => {
        try {
          await buildStep2(thisTry)
          return 'done'
        } catch (err) {
          console.error('Could not start step 2:', err)
          return 'retry'
        }
      },
      { signal, tries: STEP2_TRIES, timeoutMs: STEP2_TIMEOUT_MS },
    ).then((started) => {
      if (signal.aborted) return
      setBuilding(false)
      if (started) return
      buildingRef.current = false
      setBuildError("Couldn't pick the cuisines. Check your signal, then try again.")
    })
    // totalMembers is read once, when everyone has finished; a later change mustn't start a second build.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [everyoneDone, stage, isHost, group.id, buildAttempt])

  // Does nothing if a try is already under way, so the button and the catch-up can't start two at once.
  function tryStep2Again() {
    setBuildAttempt((n) => n + 1)
  }

  function handleRetryStep2() {
    setBuildError('')
    tryStep2Again()
  }

  // How many others already said yes to the card on screen — a light nod to the fact this is a
  // group session. Null when there's nothing to say; each design words it its own way.
  const teaseCount = deck == null || isFinished ? null : countOtherLikes(votes, deck[index].name, memberId) || null

  // `reaction` is 'craving' (a strong yes) or 'not_tonight' (a veto) from the extra buttons, otherwise null.
  function handleSwipe(direction, swipedItem, reaction = null) {
    const item = swipedItem ?? deck[index]
    setIndex((prev) => prev + 1)
    let known = Object.values(REACTIONS).includes(reaction) ? reaction : null
    if (known === REACTIONS.CRAVING) {
      if (cravingUsed) known = null // only one per round; this one is just a yes
      else setCravingUsed(true)
    }
    const swipe = { name: item.name, liked: direction === 'right', reaction: known }
    if (heldRef.current) save(heldRef.current)
    if (index < deck.length - 1) {
      hold(swipe)
    } else {
      hold(null)
      save(swipe)
    }
  }

  // Swiping carries on straight away while this saves in the background.
  function save({ name, liked, reaction }) {
    const signal = roundSignalRef.current
    recordSwipe(group.id, memberId, name, liked, reaction, { signal, onTrouble: () => setSavingTrouble(true) }).then((saved) => {
      if (signal.aborted) return
      if (saved) setVotes((prev) => addVotes(prev, [{ member_id: memberId, cuisine_name: name, liked }]))
      else catchUp() // refused, so the round has probably moved on without this screen noticing
    })
  }

  function handleUndo() {
    const undone = heldRef.current
    if (!undone) return
    if (undone.reaction === REACTIONS.CRAVING) setCravingUsed(false)
    hold(null)
    setIndex((prev) => prev - 1)
  }

  // Whether a member has already voted on the cuisine on screen (decks are shuffled per person).
  const hasVotedOnCurrent = (id) => deck != null && !isFinished && votes[id]?.[deck[index].name] !== undefined

  return {
    deck,
    deckError,
    index,
    isFinished,
    totalMembers,
    presentMembers: members ?? [],
    hasFinished,
    hasVotedOnCurrent,
    finishedCount,
    teaseCount,
    // Step 1's moods are plain yes or no. Cuisines (step 2, or a single deck) can also be Craving or Not tonight.
    reactionsEnabled: stage !== 'moods' && reactionsOn,
    cravingAvailable: !cravingUsed,
    isRematch,
    // 1 or 2 while a group round has two steps (not in a rematch), otherwise null.
    step: isRematch ? null : stage === 'moods' ? 1 : stage === 'cuisines' ? 2 : null,
    keptMoods: keptMoodIds.map((id) => moods.find((m) => m.id === id)?.title).filter(Boolean),
    // Step 2 with no moods kept: nobody liked any, so it's a mix of everything.
    isMixedDeck: stage === 'cuisines' && keptMoodIds.length === 0,
    nearbyFiltered,
    choosingStep2: stage === 'moods' && everyoneDone,
    // This person has swiped everything but a vote hasn't saved yet, so it's their signal that the
    // group is waiting for.
    votesUnsaved: savingTrouble && isFinished && !hasFinished(memberId),
    quiet,
    building,
    buildError,
    handleRetryStep2,
    handleSwipe,
    canUndo: canUndo && !isFinished,
    handleUndo,
    // For the wait at the end: what this person said yes to, and who the group is waiting for.
    myYeses: (deck ?? []).filter((item) => votes[memberId]?.[item.name]),
    waitingForNames: (members ?? []).filter((m) => waitingFor.includes(m.id)).map((m) => m.display_name),
  }
}
