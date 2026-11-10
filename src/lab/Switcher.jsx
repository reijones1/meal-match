import { useEffect, useState } from 'react'
import { currentTheme, onThemeChange, setTheme } from '../lib/theme'

const OPEN_KEY = 'mealmatch-lab-open'

function readOpen() {
  try {
    return localStorage.getItem(OPEN_KEY) === 'true'
  } catch {
    return false
  }
}

// Fixed bottom-left. Collapsed it's a 44px button; open it shows the design picker and, for
// designs that support it, light/dark. Styled by lab.css only, never by a design.
function Switcher({ designs, design, designId, onSelect, previewOpen, previewFits, onTogglePreview }) {
  const [open, setOpen] = useState(readOpen)
  const [theme, setThemeState] = useState(currentTheme)

  useEffect(() => onThemeChange(setThemeState), [])

  function toggleOpen() {
    const next = !open
    setOpen(next)
    try {
      localStorage.setItem(OPEN_KEY, String(next))
    } catch {
      // Not remembered; fine.
    }
  }

  if (!open) {
    return (
      <button type="button" className="lab-toggle" onClick={toggleOpen} aria-label={`Design lab: ${design.number} ${design.name}. Open switcher`} title="Design lab (Shift+D cycles)">
        <span className="lab-number">{design.number}</span>
      </button>
    )
  }

  return (
    <section className="lab-panel" aria-label="Design lab">
      <div className="lab-row">
        <label className="lab-label" htmlFor="lab-design">
          Design
        </label>
        <button type="button" className="lab-close" onClick={toggleOpen} aria-label="Close switcher">
          ×
        </button>
      </div>
      <select id="lab-design" className="lab-select" value={designId} onChange={(event) => onSelect(event.target.value)}>
        {designs.map((d) => (
          <option key={d.id} value={d.id}>
            {d.number} · {d.name}
          </option>
        ))}
      </select>
      <p className="lab-description">{design.description}</p>
      <p className="lab-hint">
        Link to this design: <code>?design={design.number}</code>
      </p>
      <div className="lab-row">
        <span className="lab-label">Mode</span>
        {design.supportsThemes ? (
          <div className="lab-segment" role="group" aria-label="Light or dark">
            {['light', 'dark'].map((t) => (
              <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)}>
                {t === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </div>
        ) : (
          <span className="lab-description">Follows your system</span>
        )}
      </div>
      <div className="lab-row">
        <span className="lab-label">Phone preview</span>
        {previewFits ? (
          <div className="lab-segment" role="group" aria-label="Phone preview">
            <button type="button" aria-pressed={!previewOpen} onClick={() => previewOpen && onTogglePreview()}>
              Off
            </button>
            <button type="button" aria-pressed={previewOpen} onClick={() => !previewOpen && onTogglePreview()}>
              On
            </button>
          </div>
        ) : (
          <span className="lab-description">Window too narrow</span>
        )}
      </div>
      <p className="lab-hint">Shift+D cycles designs</p>
    </section>
  )
}

export default Switcher
