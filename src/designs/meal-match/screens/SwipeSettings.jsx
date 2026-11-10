import { CARD_TYPES, DECK_SIZE_OPTIONS } from '../../../lib/deck'
import { DISHES_ENABLED } from '../../../lib/features'
import ThemeToggle from './ThemeToggle'

function SwipeSettings({ settings, onChange, disabled }) {
  function update(patch) {
    onChange({ ...settings, ...patch })
  }

  return (
    <div className="swipe-settings">
      <div className="settings-row">
        <span className="settings-label" id="settings-cards-label">Cards</span>
        <p className="settings-hint">What everyone swipes on.</p>
        <div className="pill-tabs" role="group" aria-labelledby="settings-cards-label">
          <button
            type="button"
            className={`pill-tab${settings.cardType === CARD_TYPES.CUISINES ? ' pill-tab-active' : ''}`}
            onClick={() => update({ cardType: CARD_TYPES.CUISINES })}
            aria-pressed={settings.cardType === CARD_TYPES.CUISINES}
            disabled={disabled}
          >
            Cuisines
          </button>
          {DISHES_ENABLED ? (
            <button
              type="button"
              className={`pill-tab${settings.cardType === CARD_TYPES.DISHES ? ' pill-tab-active' : ''}`}
              onClick={() => update({ cardType: CARD_TYPES.DISHES })}
              aria-pressed={settings.cardType === CARD_TYPES.DISHES}
              disabled={disabled}
            >
              Specific dishes
            </button>
          ) : (
            <button type="button" className="pill-tab" aria-disabled="true">
              Specific dishes <span className="coming-soon">Coming soon</span>
            </button>
          )}
        </div>
      </div>

      <div className="settings-row">
        <span className="settings-label" id="settings-size-label">Deck size</span>
        <p className="settings-hint">How many cards each person sees. Fewer cards means a quicker round.</p>
        <div className="pill-tabs" role="group" aria-labelledby="settings-size-label">
          {DECK_SIZE_OPTIONS.map((size) => (
            <button
              key={size}
              type="button"
              className={`pill-tab${settings.deckSize === size ? ' pill-tab-active' : ''}`}
              onClick={() => update({ deckSize: size })}
              aria-pressed={settings.deckSize === size}
              disabled={disabled}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-row settings-row-inline">
        <div>
          <span className="settings-label">Appearance</span>
          <p className="settings-hint">Light or dark. Starts with your device's setting.</p>
        </div>
        <ThemeToggle />
      </div>
    </div>
  )
}

export default SwipeSettings
