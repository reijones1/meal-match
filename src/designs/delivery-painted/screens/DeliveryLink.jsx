import { DELIVERY_ENABLED } from '../../../lib/features'

// "Staying in? Order <cuisine> instead" opens the Delivery tab. Delivery is switched off for
// now (lib/features.js), so until then it shows as coming soon and does nothing.
function DeliveryLink({ cuisine, onOpen }) {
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
