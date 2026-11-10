import { createContext, useContext } from 'react'

// The selected design (an entry from designs/index.js). Kept apart from the registry so
// designs can import shared containers without an import cycle.
export const DesignContext = createContext(null)

export function useDesign() {
  return useContext(DesignContext)
}
