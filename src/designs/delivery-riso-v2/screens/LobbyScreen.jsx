import Modal from '../../../core/components/Modal'
import { initialOf } from '../../../lib/initials'
import SwipeSettings from './SwipeSettings'
import { GearIcon } from './icons'
import { SkeletonRows } from './Loading'
import { LobbyMapContainer } from '../../../core/containers'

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
      <div className="screen">
        <h1>You've been removed from this group.</h1>
        <div className="bottom-bar">
          <button type="button" className="btn btn-primary" onClick={onLeave}>
            Back to home
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="screen">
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

      <LobbyMapContainer group={group} memberId={memberId} isHost={isHost} members={members} />

      <div>
        <div className="lobby-header">
          <h1>Waiting for more</h1>
          <p className="room-code-display" aria-label={`Join code ${group.room_code.split('').join(' ')}`}>
            {group.room_code}
          </p>
        </div>
        <p className="lobby-hint">
          Your group · {membersStatus === 'ready' ? `${members.length} joined` : 'loading…'} · Share the code so others
          can join.
        </p>
      </div>

      {/* One filled segment per person here. The app doesn't know how many are coming, so the
          last segment stays open as a placeholder for "still to join". */}
      {membersStatus === 'ready' && members.length > 0 && (
        <div className="segments" aria-hidden="true">
          {members.map((m) => (
            <span key={m.id} className="segment" />
          ))}
          <span className="segment segment-open" />
        </div>
      )}

      <section className="member-list-section" aria-label="Members">
        {membersStatus === 'loading' && <SkeletonRows avatars />}
        {membersStatus === 'error' && <p className="restaurant-status restaurant-error">{membersError}</p>}
        {membersStatus === 'ready' && members.length === 0 && (
          <p className="restaurant-status">No one has joined yet.</p>
        )}
        {membersStatus === 'ready' && members.length > 0 && (
          <ul className="member-list">
            {members.map((m) => (
              <li key={m.id}>
                <span className={`avatar${m.id === memberId ? ' avatar-self' : ''}`} aria-hidden="true">
                  {initialOf(m.display_name)}
                </span>
                <span className="member-name">
                  {m.display_name}
                  {m.id === memberId && <span className="member-role"> (you)</span>}
                  {m.is_host && <span className="member-role"> · host</span>}
                </span>
                {isHost && m.id !== memberId && (
                  <button
                    type="button"
                    className="btn-kick"
                    onClick={() => handleKickMember(m.id)}
                    disabled={kickingId === m.id}
                    aria-label={`Remove ${m.display_name}`}
                  >
                    {kickingId === m.id ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {kickError && <p className="form-error">{kickError}</p>}
        <button type="button" className="btn-refresh" onClick={loadMembers} disabled={membersStatus === 'loading'}>
          {membersStatus === 'loading' ? 'Refreshing…' : 'Refresh list'}
        </button>
      </section>

      {isHost && history.length > 0 && (
        <section className="history-section">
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
                {cuisine.name}
                {count > 1 ? ` (won ${count} times)` : ''}
              </button>
            ))}
          </div>
          {quickPickError && <p className="form-error">{quickPickError}</p>}
        </section>
      )}

      {settingsOpen && (
        <Modal title="Settings" onClose={() => setSettingsOpen(false)}>
          <SwipeSettings settings={settings} onChange={setSettings} disabled={starting || quickPicking} />
        </Modal>
      )}

      <div className="bottom-bar">
        {isHost ? (
          <button type="button" className="btn btn-primary" onClick={handleStartSwiping} disabled={starting || quickPicking}>
            {starting ? 'Starting…' : 'Start swiping'}
          </button>
        ) : (
          <p className="restaurant-status">Waiting for the host to start swiping…</p>
        )}
        {startError && <p className="form-error">{startError}</p>}
        <button type="button" className="btn-text" onClick={handleLeaveGroup} disabled={leaving}>
          {leaving ? 'Leaving…' : 'Leave group'}
        </button>
      </div>
    </div>
  )
}

export default LobbyScreen
