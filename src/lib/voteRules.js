// Pure rules for turning everyone's votes into a result (no database, no Google).
import { unlessSame } from './catchUp.js'

// A "Craving" counts as this many yeses. Each person gets one Craving per round.
export const CRAVING_WEIGHT = 1.5

// Ranks the cuisines on the deck from everyone's votes.
//  - A yes is worth 1 point. A "Craving" is worth CRAVING_WEIGHT. Only one Craving per person counts
//    (a second one from the same person counts as a plain yes).
//  - "Not tonight" is a veto: a cuisine with even one is out of the running...
//  - ...unless that would leave nothing at all (everything anyone liked was vetoed). Then the vetoes
//    are softened: the cuisines are ranked by fewest vetoes first, then by points.
//  - The most points wins outright. Only an exact tie for the lead is a draw.
// `ranked` is every cuisine still in the running, best first (for listing the runners-up).
// `vetoed` is every cuisine with a veto, `softened` says the fallback above was used.
// `deckNames` (the current deck) keeps any left-over vote that isn't on it, such as a step 1 mood
// vote, out of the count.
export function rankCuisines(swipeRows, deckNames = null) {
  const onDeck = deckNames ? new Set(deckNames) : null
  const relevant = swipeRows.filter((row) => !onDeck || onDeck.has(row.cuisine_name))

  const score = {}
  const vetoes = {}
  const cravedBy = new Set() // members whose one Craving has been counted
  for (const row of relevant) {
    if (row.reaction === 'not_tonight') vetoes[row.cuisine_name] = (vetoes[row.cuisine_name] ?? 0) + 1
    if (!row.liked) continue
    let points = 1
    if (row.reaction === 'craving' && !cravedBy.has(row.member_id)) {
      cravedBy.add(row.member_id)
      points = CRAVING_WEIGHT
    }
    score[row.cuisine_name] = (score[row.cuisine_name] ?? 0) + points
  }

  const liked = Object.keys(score)
  const vetoed = Object.keys(vetoes)
  const open = liked.filter((name) => !vetoes[name])
  const softened = open.length === 0 && liked.length > 0
  const pool = softened ? liked : open
  const veto = (name) => (softened ? (vetoes[name] ?? 0) : 0)
  const ranked = [...pool].sort((a, b) => veto(a) - veto(b) || score[b] - score[a])

  const lead = ranked[0]
  const topNames = lead === undefined ? [] : ranked.filter((n) => veto(n) === veto(lead) && score[n] === score[lead])
  return { ranked, topNames, vetoed, softened, winningCuisine: topNames.length === 1 ? topNames[0] : null }
}

// How many people said yes to `name`, out of everyone who voted on this deck: { yes, of }. null if nobody did.
export function countYeses(swipeRows, name, deckNames) {
  const rows = swipeRows.filter((row) => deckNames?.includes(row.cuisine_name))
  const yes = new Set(rows.filter((row) => row.liked && row.cuisine_name === name).map((row) => row.member_id)).size
  return yes > 0 ? { yes, of: new Set(rows.map((row) => row.member_id)).size } : null
}

// Copies of the group's result reach a browser by several routes (the answer to its own save, a live
// update, a fresh read), and not always in order. A result only ever moves forwards: the cuisines that
// tied, then perhaps fewer of them, then the host's pick, then a winner. This keeps whichever copy is
// further along, so one that arrives late can't bring back a cuisine that has already been ruled out.
export function laterTally(known, next) {
  if (!known || !next) return next ?? known
  if (known.id !== next.id) return new Date(next.created_at) < new Date(known.created_at) ? known : next
  const progress = (tally) => [tally.winning_cuisine ? 1 : 0, tally.skip_rematch ? 1 : 0, -tally.candidate_cuisines.length]
  const [had, has] = [progress(known), progress(next)]
  const differs = had.findIndex((value, i) => value !== has[i])
  if (differs === -1) return unlessSame(next)(known)
  return has[differs] > had[differs] ? next : known
}

// What the host writes into the tally: the tied top names, and the winner if there is exactly one.
export function computeMajorityResult(swipeRows, totalMembers, deckNames = null) {
  const { topNames, winningCuisine, vetoed, softened } = rankCuisines(swipeRows, deckNames)
  return { topNames, hasMajority: winningCuisine !== null, winningCuisine, vetoed, softened }
}
