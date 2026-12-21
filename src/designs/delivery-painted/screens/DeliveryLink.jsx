import { DELIVERY_ENABLED } from '../../../lib/features'

// "Staying in? Order <cuisine> instead" opens the Delivery tab. Delivery is switched off for
// now (lib/features.js), so until then the link is not shown at all.
function DeliveryLink({ cuisine, onOpen }) {
  if (!DELIVERY_ENABLED) return null
  return (
    <button
      type="button"
      className="btn-text"
      aria-disabled={!DELIVERY_ENABLED || undefined}
      onClick={() => DELIVERY_ENABLED && onOpen()}
    >
      Staying in? Order {cuisine.name} instead
      {!DELIVERY_ENABLED && (
        <>
          {' '}
          <span className="coming-soon">(coming soon)</span>
        </>
      )}
    </button>
  )
}

export default DeliveryLink
