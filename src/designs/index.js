import deliveryPainted from './delivery-painted'

// The live site carries Meal Match v3 and nothing else. In development the older designs are
// added, for the switcher and the tests; the live build leaves out older.js and all it brings in.
const olderDesigns = import.meta.env.DEV ? (await import('./older')).olderDesigns : []

// Every design in the lab. To add one, create designs/<id>/ with the next unused number in its
// meta.js (see designs/README.md) and list it in older.js. The switcher sorts by number.
export const designs = [...olderDesigns, deliveryPainted].sort((a, b) => a.number - b.number)

export const DEFAULT_DESIGN_ID = 'delivery-painted' // Meal Match v3
