import { useEffect, useRef } from 'react'

// The heading of a screen. When the screen appears, the focus moves here, so that a screen reader says where
// they are now and the Tab key carries on from there. The button that was tapped to get here has gone, and the
// browser would otherwise start again from the top without a word.
//
// Left alone if something else has the focus (a text box, say), or on arrival, before they've done anything.
function ScreenHeading({ children, ...props }) {
  const ref = useRef(null)
  useEffect(() => {
    const nothingFocused = document.activeElement === document.body
    if (nothingFocused && navigator.userActivation?.hasBeenActive) ref.current.focus({ preventScroll: true })
  }, [])

  return (
    <h1 ref={ref} tabIndex={-1} {...props}>
      {children}
    </h1>
  )
}

export default ScreenHeading
