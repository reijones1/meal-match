// The last swipe of a group round is held on the phone until the next one, so it can be undone (see
// useGroupSwipe). Kept in sessionStorage too, so a refresh in between doesn't bring that card back.
// It says which round and person it belongs to; one from anywhere else is ignored.
const KEY = 'mealmatch-last-swipe'

export function keepLastSwipe(swipe, { storage } = {}) {
  try {
    const place = storage ?? sessionStorage
    if (swipe) place.setItem(KEY, JSON.stringify(swipe))
    else place.removeItem(KEY)
  } catch {
    // Storage blocked: after a refresh that one card comes up again.
  }
}

export function readLastSwipe({ memberId, startedAt }, { storage } = {}) {
  try {
    const { name, liked, reaction, ...from } = JSON.parse((storage ?? sessionStorage).getItem(KEY))
    if (from.memberId !== memberId || from.startedAt !== startedAt || typeof name !== 'string') return null
    return { name, liked: liked === true, reaction: reaction ?? null }
  } catch {
    return null
  }
}
