// First letter of a display name for avatars (handles emoji and accented letters as one character).
export function initialOf(name) {
  const first = [...(name ?? '').trim()][0]
  return first ? first.toLocaleUpperCase() : '?'
}
