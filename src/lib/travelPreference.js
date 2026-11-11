// LAB ONLY (design-lab branch). The travel mode picked on Home (design 4) before a group
// exists. A round you start as host begins on it, and so does playing on your own.
const KEY = 'mealmatch-travel-mode'
export const TRAVEL_MODES = ['WALKING', 'TRANSIT', 'DRIVING']

export function getTravelPreference() {
  try {
    const value = localStorage.getItem(KEY)
    return TRAVEL_MODES.includes(value) ? value : null
  } catch {
    return null
  }
}

export function setTravelPreference(mode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    // Not remembered; it still applies for this visit.
  }
}
