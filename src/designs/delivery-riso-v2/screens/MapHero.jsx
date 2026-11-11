import { createPortal } from 'react-dom'

// The results map, full width behind the bottom sheet. It's rendered at the top of the page
// (a portal into <body>) so the sheet can slide over it while the map stays tappable.
function MapHero({ children }) {
  return createPortal(<div className="map-hero">{children}</div>, document.body)
}

export default MapHero
