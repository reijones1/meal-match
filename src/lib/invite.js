// Invite links: an address that opens the Join screen with the group's code already filled in, such as
// https://meal-match-reijones1.vercel.app/#join=KX7M2P. No database or React here, so it can be tested alone.
//
// The code goes after the # because browsers keep that part to themselves: it isn't sent to Vercel, or
// told to Google or Supabase as the page the visitor is on. The link follows the code's own rules (24
// hours, and not during a round), which the database checks when someone joins.

export function inviteLink(roomCode, { origin, pathname } = window.location) {
  return `${origin}${pathname}#join=${roomCode}`
}

// The code in the address, or null. The address could hold anything, so whatever doesn't look like a
// join code is ignored.
export function readInviteCode({ hash } = window.location) {
  const match = /^#join=([a-z0-9]{1,6})(?![a-z0-9])/i.exec(hash)
  return match ? match[1].toUpperCase() : null
}

// For when the link has done its job, so that a refresh doesn't open the Join screen again.
export function clearInviteFromAddress({ location, history } = window) {
  if (readInviteCode(location)) history.replaceState(history.state, '', location.pathname + location.search)
}

const MESSAGE = { title: 'Meal Match', text: 'Help us pick somewhere to eat. Join our group on Meal Match:' }

// Must be called straight from a tap: browsers refuse to open the share menu or copy otherwise.
// Resolves to 'shared' (the share menu opened, whether or not they went on to send it), 'copied', or
// 'failed' if this browser allows neither.
export async function sendInvite(url, { navigator, matchMedia } = window) {
  // Some computers have a share menu too, but there a copied link is quicker to paste into a chat.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ ...MESSAGE, url })
      return 'shared'
    } catch (err) {
      if (err.name === 'AbortError') return 'shared' // they closed the menu
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'failed'
  }
}

// What to say when a link doesn't work, by the database's error. Someone who tapped a link never typed a
// code, so the usual wording (FRIENDLY_ERRORS in groups.js) would make no sense to them.
export const INVITE_ERRORS = {
  // Too old, or everyone has left the group. The database doesn't say which, on purpose.
  GROUP_NOT_FOUND: "This invite doesn't work any more. Ask your friends for a new one.",
  GROUP_ALREADY_STARTED: "They've already started a round. Try again once the host taps Play again.",
}
