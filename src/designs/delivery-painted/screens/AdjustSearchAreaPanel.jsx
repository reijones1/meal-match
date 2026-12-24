import { useState } from 'react'
import Modal from '../../../core/components/Modal'
import { AddressSearchContainer, MapPickerContainer } from '../../../core/containers'

const TABS = [
  { id: 'manual', label: 'Address' },
  { id: 'anchor', label: 'A person' },
  { id: 'visual', label: 'On the map' },
]

// Address search: state from core/hooks/useAddressSearch.
export function AddressSearchTab({ applying, input, setInput, suggestions, error, handlePick }) {
  return (
    <div className="adjust-search-tab">
      <p className="lobby-hint">Search restaurants near an address instead of using GPS.</p>
      <input
        type="text"
        className="room-code-input"
        aria-label="Address"
        placeholder="Address, neighbourhood or landmark"
        value={input}
        onChange={(event) => setInput(event.target.value)}
        disabled={applying}
        autoFocus
      />
      {suggestions.length > 0 && (
        <ul className="autocomplete-list">
          {suggestions.map((s) => (
            <li key={s.placeId}>
              <button type="button" onClick={() => handlePick(s)} disabled={applying}>
                {s.text}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  )
}

function AnchorTab({ members, currentAnchorId, onApply, applying }) {
  const withLocation = members.filter((m) => m.lat != null && m.lng != null)

  return (
    <div className="adjust-search-tab">
      <p className="lobby-hint">Use one person's location as the search center for everyone.</p>
      {withLocation.length === 0 ? (
        <p className="restaurant-status">No one's location is available yet.</p>
      ) : (
        <ul className="member-list">
          {withLocation.map((m) => (
            <li key={m.id}>
              <span className="member-name">{m.display_name}</span>
              <button
                type="button"
                className="btn-text"
                disabled={applying || m.id === currentAnchorId}
                onClick={() => onApply({ mode: 'anchor', anchorMemberId: m.id, label: m.display_name })}
              >
                {m.id === currentAnchorId ? 'In use' : 'Use'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Map picker: the map itself is driven by core/hooks/useMapPicker.
export function MapPickerTab({ applying, mapDivRef, pendingPosition, handleUseLocation }) {
  return (
    <div className="adjust-search-tab">
      <p className="lobby-hint">Drag the pin to set where the search starts from.</p>
      <div ref={mapDivRef} className="adjust-search-map" />
      <button type="button" className="btn btn-primary" onClick={handleUseLocation} disabled={applying || !pendingPosition}>
        {applying ? 'Applying…' : 'Use this location'}
      </button>
    </div>
  )
}

// `showAnchorTab` defaults to true (group mode) — solo mode passes false since "anchor to a
// person" has no meaning with only one person in the session.
// `radius` ({ options, current, busy, onSelect }) adds a "How far" choice (1, 5, 10 miles) at the top, so the
// results screen itself stays uncluttered.
function AdjustSearchAreaPanel({ members, currentAnchorId = null, applying, applyError, onApply, onClose, showAnchorTab = true, radius = null }) {
  const [activeTab, setActiveTab] = useState('manual')
  const tabs = showAnchorTab ? TABS : TABS.filter((tab) => tab.id !== 'anchor')

  return (
    <Modal title="Adjust search area" onClose={onClose}>
      {radius && (
        <>
          <p className="lobby-hint">How far to look</p>
          <div className="pill-tabs" role="group" aria-label="Search radius">
            {radius.options.map((r) => (
              <button
                key={r}
                type="button"
                className={`pill-tab${radius.current === r ? ' pill-tab-active' : ''}`}
                aria-pressed={radius.current === r}
                disabled={radius.busy}
                onClick={() => radius.onSelect(r)}
              >
                {r} mi
              </button>
            ))}
          </div>
          <p className="lobby-hint">Where to look from</p>
        </>
      )}
      <div className="pill-tabs" role="group" aria-label="Adjust search area mode">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`pill-tab${activeTab === tab.id ? ' pill-tab-active' : ''}`}
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'manual' && <AddressSearchContainer onApply={onApply} applying={applying} />}
      {showAnchorTab && activeTab === 'anchor' && (
        <AnchorTab members={members} currentAnchorId={currentAnchorId} onApply={onApply} applying={applying} />
      )}
      {activeTab === 'visual' && <MapPickerContainer members={members} onApply={onApply} applying={applying} />}

      {applyError && <p className="form-error" role="alert">{applyError}</p>}
    </Modal>
  )
}

export default AdjustSearchAreaPanel
