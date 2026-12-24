import Modal from '../../../core/components/Modal'
import { InviteContainer, LobbyMapContainer } from '../../../core/containers'
import { initialOf } from '../../../lib/initials'
import SwipeSettings from './SwipeSettings'
import { GearIcon } from './icons'
import { SkeletonRows } from './Loading'
import ScreenHeading from './ScreenHeading'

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
  canSeeResult,
  handleSeeResult,
}) {
  if (kickedOut) {
    return (
      <div className="screen">
        <ScreenHeading>You've been removed from this group.</ScreenHeading>
        <div className="bottom-bar">
          <button type="button" className="btn btn-primary" onClick={onLeave}>
            Back to home
          </button>
        </div>
      </div>
    )
  }

  const renderMembers = (locationStates) => (
      <section className="member-list-section" aria-label="Members">
        {membersStatus === 'loading' && <SkeletonRows avatars />}
        {membersStatus === 'error' && <p className="restaurant-status restaurant-error" role="alert">{membersError}</p>}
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
                  {locationStates[m.id] === 'off' && <span className="member-role"> · Location off</span>}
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
        {kickError && <p className="form-error" role="alert">{kickError}</p>}
        <button type="button" className="btn-refresh" onClick={loadMembers} disabled={membersStatus === 'loading'}>
          {membersStatus === 'loading' ? 'Refreshing…' : 'Refresh list'}
        </button>
      </section>
  )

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

      <div>
        <div className="lobby-header">
          <ScreenHeading>
            {membersStatus === 'ready' ? `${members.length} ${members.length === 1 ? 'person' : 'people'} here` : 'Your group'}
          </ScreenHeading>
          <p className="room-code-display" aria-label={`Join code ${group.room_code.split('').join(' ')}`}>
            {group.room_code}
          </p>
        </div>
        <InviteContainer group={group} />
      </div>

      {membersStatus === 'ready' && members.length > 0 && (
        <div className="segments" aria-hidden="true">
          {members.map((m) => (
            <span key={m.id} className="segment" />
          ))}
        </div>
      )}

      <LobbyMapContainer group={group} memberId={memberId} isHost={isHost} members={members}>
        {renderMembers}
      </LobbyMapContainer>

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
          {quickPickError && <p className="form-error" role="alert">{quickPickError}</p>}
        </section>
      )}

      {settingsOpen && (
        <Modal title="Settings" onClose={() => setSettingsOpen(false)}>
          <SwipeSettings settings={settings} onChange={setSettings} disabled={starting || quickPicking} twoStep />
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
        {startError && <p className="form-error" role="alert">{startError}</p>}
        <div className="footer-links">
          {canSeeResult && (
            <button type="button" className="btn-text" onClick={handleSeeResult} disabled={starting || quickPicking}>
              Back to the result
            </button>
          )}
          <button type="button" className="btn-text" onClick={handleLeaveGroup} disabled={leaving}>
            {leaving ? 'Leaving…' : 'Leave group'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default LobbyScreen
