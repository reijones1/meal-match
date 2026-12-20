import original from './original'
import mealMatch from './meal-match'
import deliveryRiso from './delivery-riso'
import deliveryRisoV2 from './delivery-riso-v2'
import deliveryPainted from './delivery-painted'

// Every design in the lab. To add one, create designs/<id>/ with the next unused number in its
// meta.js (see designs/README.md) and list it here. The switcher sorts by number.
export const designs = [original, mealMatch, deliveryRiso, deliveryRisoV2, deliveryPainted].sort((a, b) => a.number - b.number)

export const DEFAULT_DESIGN_ID = 'meal-match'
