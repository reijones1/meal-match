import { useEffect, useLayoutEffect } from 'react'
import { DesignContext } from '../core/designContext'
import Router from '../core/Router'
import { designs } from '../designs'
import { useDesignChoice } from './useDesignChoice'
import Switcher from './Switcher'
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

function DesignLab() {
  const { design, designId, setDesignId, cycle } = useDesignChoice()
  useDesignAssets(design)

  // Shift+D cycles designs (not while typing).
  useEffect(() => {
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
      <Switcher designs={designs} design={design} designId={designId} onSelect={setDesignId} />
    </>
  )
}

export default DesignLab
