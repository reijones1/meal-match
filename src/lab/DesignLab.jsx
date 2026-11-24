import { useEffect, useLayoutEffect, useState } from 'react'
import { DesignContext } from '../core/designContext'
import Router from '../core/Router'
import { designs } from '../designs'
import { useDesignChoice } from './useDesignChoice'
import Switcher from './Switcher'
import PhonePreview from './PhonePreview'
import { IS_EMBEDDED, onLabMessage, PHONE_SIZES } from './embed'
import { LAB_ENABLED } from './labEnabled'
import { setTheme } from '../lib/theme'
import './lab.css'

function upsert(tag, id) {
  let el = document.getElementById(id)
  if (!el) {
    el = document.createElement(tag)
    el.id = id
    document.head.appendChild(el)
  }
  return el
}

// Loads only the selected design's CSS and fonts, so designs can't affect each other.
function useDesignAssets(design) {
  useLayoutEffect(() => {
    upsert('style', 'design-css').textContent = design.css.join('\n')
    document.querySelectorAll('link[data-design-font]').forEach((link) => link.remove())
    for (const href of design.fonts) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = href
      link.dataset.designFont = ''
      document.head.appendChild(link)
    }
    document.documentElement.dataset.design = design.id
  }, [design])
}

const PREVIEW_KEY = 'mealmatch-lab-phone'
// The phone sits beside the app, so it only appears when the window is wide enough for both.
const MIN_WIDTH_FOR_PREVIEW = 900

function readPreview() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREVIEW_KEY))
    if (saved && PHONE_SIZES.some((s) => s.id === saved.sizeId)) return saved
  } catch {
    // Nothing saved, or storage blocked.
  }
  return { open: false, sizeId: 'standard' }
}

function useWindowWidth() {
  const [width, setWidth] = useState(window.innerWidth)
  useEffect(() => {
    const handle = () => setWidth(window.innerWidth)
    window.addEventListener('resize', handle)
    return () => window.removeEventListener('resize', handle)
  }, [])
  return width
}

function DesignLab() {
  const { design, designId, setDesignId, cycle } = useDesignChoice()
  useDesignAssets(design)
  const [preview, setPreview] = useState(readPreview)
  const windowWidth = useWindowWidth()
  const previewFits = windowWidth >= MIN_WIDTH_FOR_PREVIEW

  function updatePreview(patch) {
    const next = { ...preview, ...patch }
    setPreview(next)
    try {
      localStorage.setItem(PREVIEW_KEY, JSON.stringify(next))
    } catch {
      // Not remembered; fine.
    }
  }

  // Inside the phone preview: follow the main window's design and theme.
  useEffect(() => {
    if (!LAB_ENABLED || !IS_EMBEDDED) return undefined
    document.documentElement.classList.add('lab-embedded')
    return onLabMessage((message) => {
      if (message.designId) setDesignId(message.designId)
      if (message.theme) setTheme(message.theme)
    })
  }, [setDesignId])

  // Light/dark chosen in one window (main or phone) reaches the other: both save it under the
  // same key, and the browser tells the other window when it changes.
  useEffect(() => {
    function handleStorage(event) {
      if (event.key === 'mealmatch-theme' && (event.newValue === 'light' || event.newValue === 'dark')) {
        setTheme(event.newValue)
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  // Shift+D cycles designs (not while typing, and not inside the phone preview).
  useEffect(() => {
    if (!LAB_ENABLED || IS_EMBEDDED) return undefined
    function handleKeyDown(event) {
      if (!event.shiftKey || event.key.toLowerCase() !== 'd' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      event.preventDefault()
      cycle(1)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  return (
    <>
      <DesignContext.Provider value={design}>
        <Router />
      </DesignContext.Provider>
      {LAB_ENABLED && !IS_EMBEDDED && (
        <>
          <Switcher
            designs={designs}
            design={design}
            designId={designId}
            onSelect={setDesignId}
            previewOpen={preview.open}
            previewFits={previewFits}
            onTogglePreview={() => updatePreview({ open: !preview.open })}
          />
          {preview.open && previewFits && (
            <PhonePreview
              designId={designId}
              sizeId={preview.sizeId}
              onSizeChange={(sizeId) => updatePreview({ sizeId })}
              onClose={() => updatePreview({ open: false })}
            />
          )}
        </>
      )}
    </>
  )
}

export default DesignLab
