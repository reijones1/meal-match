// Handing something over to a chat. No database or React here, so it can be tested alone.

// `message` is what the share menu gets: { title, text, url }, all optional. `copy` goes on the clipboard instead
// where there's no share menu. Must be called straight from a tap: browsers refuse to do either otherwise.
// Resolves to 'shared' (the share menu opened, whether or not they went on to send it), 'copied', or
// 'failed' if this browser allows neither.
export async function share(message, copy, { navigator, matchMedia } = window) {
  // Some computers have a share menu too, but there something copied is quicker to paste into a chat.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share(message)
      return 'shared'
    } catch (err) {
      if (err.name === 'AbortError') return 'shared' // they closed the menu
    }
  }
  try {
    await navigator.clipboard.writeText(copy)
    return 'copied'
  } catch {
    return 'failed'
  }
}
