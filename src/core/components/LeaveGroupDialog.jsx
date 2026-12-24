import Modal from './Modal'

// Asked when someone in a group presses the phone's Back button, which used to close the app on them.
function LeaveGroupDialog({ onStay, onLeave }) {
  return (
    <Modal title="Leave the group?" onClose={onStay}>
      <p>The others will carry on without you.</p>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onStay}>
          Stay
        </button>
        <button type="button" className="btn-text" onClick={onLeave}>
          Leave group
        </button>
      </div>
    </Modal>
  )
}

export default LeaveGroupDialog
