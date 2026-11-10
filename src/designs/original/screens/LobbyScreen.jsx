import Modal from '../../../core/components/Modal'
import SwipeSettings from './SwipeSettings'
import { GearIcon } from './icons'

function LobbyScreen({
  group,
  memberId,
  isHost,
  onLeave,
  members,
  membersStatus,
  membersError,
  leaving,
  starting,
  startError,
  history,
  quickPicking,
  quickPickError,
  kickingId,
  kickError,
  kickedOut,
  settings,
  setSettings,
  settingsOpen,
  setSettingsOpen,
  loadMembers,
  handleLeaveGroup,
  handleKickMember,
  handleStartSwiping,
  handleQuickPick,
}) {
  if (kickedOut) {
    return (
      <div className="lobby-screen">
        <h2>You've been removed from this group.</h2>
        <button type="button" className="btn btn-primary" onClick={onLeave}>
          Back to home
        </button>
      </div>
    )
  }

  return (
    <div className="lobby-screen">
      {isHost && (
        <button
          type="button"
          className="settings-trigger"
          onClick={() => setSettingsOpen(true)}
          aria-label="Session settings"
        >
          <GearIcon />
        </button>
      )}

      <p className="lobby-label">Room code</p>
      <div className="room-code-display">{group.room_code}</div>
      <p className="lobby-hint">Share this code so others can join.</p>

      <div className="member-list-section">
        <div className="member-list-header">
          <h3>Who's here</h3>
          <button type="button" className="btn btn-refresh" onClick={loadMembers} disabled={membersStatus === 'loading'}>
            {membersStatus === 'loading' ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {membersStatus === 'loading' && <p className="restaurant-status">Loading members…</p>}
        {membersStatus === 'error' && <p className="restaurant-status restaurant-error">{membersError}</p>}
        {membersStatus === 'ready' && members.length === 0 && (
          <p className="restaurant-status">No one has joined yet.</p>
        )}
        {membersStatus === 'ready' && members.length > 0 && (
          <ul className="member-list">
            {members.map((m) => (
              <li key={m.id}>
                <span>
                  {m.display_name}
                  {m.is_host ? ' (host)' : ''}
                </span>
                {isHost && m.id !== memberId && (
                  <button
                    type="button"
                    className="btn btn-kick"
                    onClick={() => handleKickMember(m.id)}
                    disabled={kickingId === m.id}
                  >
                    {kickingId === m.id ? 'Kicking…' : 'Kick'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {kickError && <p className="form-error">{kickError}</p>}
      </div>

      {isHost && history.length > 0 && (
        <div className="history-section">
          <p className="lobby-hint">Or pick something you've had before:</p>
          <div className="cuisine-chip-row">
            {history.map(({ cuisine, count }) => (
              <button
                key={cuisine.id}
                type="button"
                className="pill-tab"
                onClick={() => handleQuickPick(cuisine.name)}
                disabled={quickPicking || starting}
              >
                {cuisine.emoji} {cuisine.name}
                {count > 1 ? ` (won ${count} times)` : ''}
              </button>
            ))}
          </div>
          {quickPickError && <p className="form-error">{quickPickError}</p>}
        </div>
      )}

      {settingsOpen && (
        <Modal title="Session settings" onClose={() => setSettingsOpen(false)}>
          <SwipeSettings settings={settings} onChange={setSettings} disabled={starting || quickPicking} />
        </Modal>
      )}

      {isHost && (
        <button type="button" className="btn btn-primary" onClick={handleStartSwiping} disabled={starting || quickPicking}>
          {starting ? 'Starting…' : 'Start swiping'}
        </button>
      )}
      {!isHost && (
        <p className="restaurant-status">Waiting for the host to start swiping…</p>
      )}
      {startError && <p className="form-error">{startError}</p>}

      <button type="button" className="btn btn-restart" onClick={handleLeaveGroup} disabled={leaving}>
        {leaving ? 'Leaving…' : 'Leave group'}
      </button>
    </div>
  )
}

export default LobbyScreen
