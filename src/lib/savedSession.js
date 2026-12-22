// Remembers which group this tab is in, so refreshing the page (or a phone reloading a tab it had put
// to sleep) brings the person back to their round instead of the home page. Kept in sessionStorage:
// only this tab can see it, and it goes when the tab is closed. Holds ids and the room code, no names.
const KEY = 'mealmatch-session'
// A tab left open from another day should start fresh, not drop someone into an old group.
export const MAX_AGE_MS = 2 * 60 * 60 * 1000

export function saveSession({ group, memberId, screen }, { storage, now = Date.now() } = {}) {
  try {
    const { id, room_code } = group
    const saved = { group: { id, room_code }, memberId, screen, savedAt: now }
    ;(storage ?? sessionStorage).setItem(KEY, JSON.stringify(saved))
  } catch {
    // Storage blocked (some private modes): a refresh goes to the home page, as it always used to.
  }
}

export function readSession({ storage, now = Date.now() } = {}) {
  try {
    const saved = JSON.parse((storage ?? sessionStorage).getItem(KEY))
    if (!saved?.group?.id || !saved.memberId || !(now - saved.savedAt < MAX_AGE_MS)) return null
    return saved
  } catch {
    return null
  }
}

export function clearSession({ storage } = {}) {
  try {
    ;(storage ?? sessionStorage).removeItem(KEY)
  } catch {
    // Nothing was stored.
  }
}

// Which screen someone belongs on when they come back, from what the database says now rather than
// where they were, because the group may have moved on without them.
//  - A round is under way and has no result yet: swiping. (Votes already in are remembered there.)
//  - They were back in the lobby: stay there. The last round's result is kept until the next one starts.
//  - Otherwise the result if there is one, or the lobby.
export function screenToReturnTo(savedScreen, { roundStarted, hasResult }) {
  if (roundStarted && !hasResult) return 'swipe'
  if (savedScreen === 'lobby') return 'lobby'
  return hasResult ? 'results' : 'lobby'
}
