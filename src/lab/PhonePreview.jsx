import { useEffect, useRef, useState } from 'react'
import { currentTheme, onThemeChange } from '../lib/theme'
import { LAB_MESSAGE, PHONE_SIZES } from './embed'


const CHROME_HEIGHT = 40 // the bar above the screen
const MARGIN = 16

// A second copy of the app at phone size, docked on the right. It follows the main window's
// design and light/dark choice, but has its own state (it's like a second tab).
function PhonePreview({ designId, sizeId, onSizeChange, onClose }) {
  const frameRef = useRef(null)
  const size = PHONE_SIZES.find((s) => s.id === sizeId) ?? PHONE_SIZES[1]
  const [viewportHeight, setViewportHeight] = useState(window.innerHeight)

  useEffect(() => {
    const handle = () => setViewportHeight(window.innerHeight)
    window.addEventListener('resize', handle)
    return () => window.removeEventListener('resize', handle)
  }, [])

  // Scale the phone down to fit the window's height; never up.
  const scale = Math.min(1, (viewportHeight - CHROME_HEIGHT - MARGIN * 2) / size.height)
  const shownWidth = Math.round(size.width * scale)

  // Reserve room on the right so the main view isn't hidden behind the phone.
  useEffect(() => {
    document.documentElement.style.setProperty('--lab-preview-width', `${shownWidth + MARGIN * 2}px`)
    document.documentElement.classList.add('lab-preview-open')
    return () => document.documentElement.classList.remove('lab-preview-open')
  }, [shownWidth])

  function send(message) {
    frameRef.current?.contentWindow?.postMessage({ type: LAB_MESSAGE, ...message }, window.location.origin)
  }

  // Keep the phone on the same design and theme as the main window, without reloading it.
  useEffect(() => {
    send({ designId })
  }, [designId])
  useEffect(() => onThemeChange((theme) => send({ theme })), [])

  // The design it starts on comes from the URL; after that, changes arrive as messages.
  const [src] = useState(() => {
    const url = new URL(window.location.href)
    url.search = ''
    url.searchParams.set('design', designId)
    return url.toString()
  })

  return (
    <aside className="lab-phone" style={{ width: shownWidth }} aria-label="Phone preview">
      <div className="lab-phone-bar">
        <select
          className="lab-phone-size"
          value={size.id}
          onChange={(event) => onSizeChange(event.target.value)}
          aria-label="Phone size"
        >
          {PHONE_SIZES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="lab-close"
          onClick={() => frameRef.current?.contentWindow?.location.reload()}
          aria-label="Reload phone preview"
          title="Reload"
        >
          ↻
        </button>
        <button type="button" className="lab-close" onClick={onClose} aria-label="Close phone preview">
          ×
        </button>
      </div>
      <div className="lab-phone-screen" style={{ width: shownWidth, height: Math.round(size.height * scale) }}>
        <iframe
          ref={frameRef}
          title={`Meal Match at ${size.width}×${size.height}`}
          src={src}
          onLoad={() => {
            send({ designId })
            send({ theme: currentTheme() })
          }}
          style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}
        />
      </div>
    </aside>
  )
}

export default PhonePreview
