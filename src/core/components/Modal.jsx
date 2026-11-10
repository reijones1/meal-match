import { useDialogFocus } from '../../lib/useDialogFocus'
import { useDesign } from '../designContext'

// Shared pop-up behaviour (focus trap, Escape, scrim click). Styling comes from the design's
// CSS classes; the close icon from its icon set.
function Modal({ title, onClose, children }) {
  const panelRef = useDialogFocus(onClose)
  const { CloseIcon } = useDesign().icons

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        ref={panelRef}
        className="modal-panel"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-header">
          <h3>{title}</h3>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export default Modal
