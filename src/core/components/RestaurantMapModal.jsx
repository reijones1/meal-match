import { useEffect, useRef } from 'react'
import RestaurantMap from './RestaurantMap'
import { useDialogFocus } from '../../lib/useDialogFocus'
import { useDesign } from '../designContext'

// Full-screen map with the list beside it. Cards and the close icon come from the design.
function RestaurantMapModal({ userLocation, restaurants, activeId, onSelect, muted, shortlist, cuisineEmoji, travelMode, groupMode = false, onClose }) {
  const itemRefs = useRef({})
  const { RestaurantCard } = useDesign().screens
  const { CloseIcon } = useDesign().icons

  const panelRef = useDialogFocus(onClose)

  // Keeps the marker highlight (from either a marker click or a card tap) and the list in
  // sync: whichever restaurant becomes active scrolls into view here too.
  useEffect(() => {
    itemRefs.current[activeId]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [activeId])

  return (
    <div className="map-modal-overlay" onClick={onClose}>
      <div
        ref={panelRef}
        className="map-modal-panel"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Map of nearby restaurants"
      >
        <div className="map-modal-map">
          <RestaurantMap
            variant="full"
            userLocation={userLocation}
            restaurants={restaurants}
            activeId={activeId}
            onMarkerClick={onSelect}
            muted={muted}
            shortlist={shortlist}
            cuisineEmoji={cuisineEmoji}
          />
          <button type="button" className="map-modal-close" onClick={onClose} aria-label="Close map">
            <CloseIcon />
          </button>
        </div>

        <ul className="map-modal-list restaurant-list">
          {restaurants.map((r, index) => (
            <li key={r.id} ref={(el) => { itemRefs.current[r.id] = el }}>
              <RestaurantCard
                restaurant={r}
                index={index}
                active={r.id === activeId}
                onSelect={onSelect}
                userLocation={userLocation}
                travelMode={travelMode}
                groupMode={groupMode}
              />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export default RestaurantMapModal
