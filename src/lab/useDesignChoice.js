import { useEffect, useState } from 'react'
import { designs, DEFAULT_DESIGN_ID } from '../designs'
import { LAB_ENABLED } from './labEnabled'

const STORAGE_KEY = 'mealmatch-design'

function isKnown(id) {
  return designs.some((d) => d.id === id)
}

// Accepts a design's id ("meal-match") or its number ("2").
function resolve(value) {
  if (value == null) return null
  const match = designs.find((d) => d.id === value || String(d.number) === value)
  return match?.id ?? null
}

// ?design=<id or number> in the URL wins, then the last choice saved in this browser, then the
// default.
function initialDesignId() {
  if (!LAB_ENABLED) return DEFAULT_DESIGN_ID
  const fromUrl = resolve(new URLSearchParams(window.location.search).get('design'))
  if (fromUrl) return fromUrl
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isKnown(saved)) return saved
  } catch {
    // Storage blocked (private mode etc.): fall through to the default.
  }
  return DEFAULT_DESIGN_ID
}

export function useDesignChoice() {
  const [designId, setDesignId] = useState(initialDesignId)

  useEffect(() => {
    if (!LAB_ENABLED) return
    try {
      localStorage.setItem(STORAGE_KEY, designId)
    } catch {
      // Not saved; the choice still applies for this visit.
    }
    // Keep a ?design= in the address bar in step, so a reload shows what's on screen.
    const url = new URL(window.location.href)
    if (url.searchParams.has('design') && resolve(url.searchParams.get('design')) !== designId) {
      url.searchParams.set('design', designId)
      window.history.replaceState(null, '', url)
    }
  }, [designId])

  const design = designs.find((d) => d.id === designId)

  function cycle(step = 1) {
    const i = designs.findIndex((d) => d.id === designId)
    setDesignId(designs[(i + step + designs.length) % designs.length].id)
  }

  return { design, designId, setDesignId, cycle }
}
