import { cuisines } from '../../../data/cuisines'
import { moods } from '../../../data/moods'
import { CARD_TYPES, DECK_SIZE_OPTIONS } from '../../../lib/deck'
import { MIN_ENABLED_CUISINES, MIN_ENABLED_MOODS } from '../../../lib/moodDeck'
import { DISHES_ENABLED } from '../../../lib/features'
import ThemeToggle from './ThemeToggle'

// `twoStep`: group rounds, where everyone swipes six moods first and this sets the cuisine cards after.
function SwipeSettings({ settings, onChange, disabled, twoStep = false }) {
  function update(patch) {
    onChange({ ...settings, ...patch })
  }

  // What's switched off is kept as a list of ids (empty = everything on, the normal round).
  const offMoods = settings.offMoods ?? []
  const offCuisines = settings.offCuisines ?? []
  const moodsOn = moods.length - offMoods.length
  const cuisinesOn = cuisines.length - offCuisines.length
  const toggle = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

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
        <p className="settings-hint">
          {twoStep
            ? 'How many cuisine cards each person sees in step 2, after the six moods. Fewer cards means a quicker round.'
            : 'How many cards each person sees. Fewer cards means a quicker round.'}
        </p>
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

      {twoStep && settings.cardType === CARD_TYPES.CUISINES && (
        <>
          <div className="settings-row">
            <span className="settings-label" id="settings-reactions-label">Craving and Not tonight</span>
            <p className="settings-hint">
              Extra buttons in step 2. Craving is a strong yes (worth 1½ yeses, one each). Not tonight rules a cuisine out for everyone.
            </p>
            <div className="pill-tabs" role="group" aria-labelledby="settings-reactions-label">
              {[
                ['On', true],
                ['Off', false],
              ].map(([label, value]) => (
                <button
                  key={label}
                  type="button"
                  className={`pill-tab${(settings.reactionsOn !== false) === value ? ' pill-tab-active' : ''}`}
                  onClick={() => update({ reactionsOn: value })}
                  aria-pressed={(settings.reactionsOn !== false) === value}
                  disabled={disabled}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-row">
            <span className="settings-label" id="settings-moods-label">Moods</span>
            <p className="settings-hint">
              Which of the six moods come up in step 1. Keep at least {MIN_ENABLED_MOODS}. {moodsOn} of {moods.length} on.
            </p>
            <div className="cuisine-chip-row" role="group" aria-labelledby="settings-moods-label">
              {moods.map((mood) => {
                const on = !offMoods.includes(mood.id)
                return (
                  <button
                    key={mood.id}
                    type="button"
                    className={`pill-tab${on ? ' pill-tab-active' : ''}`}
                    onClick={() => update({ offMoods: toggle(offMoods, mood.id) })}
                    aria-pressed={on}
                    disabled={disabled || (on && moodsOn <= MIN_ENABLED_MOODS)}
                  >
                    {mood.emoji} {mood.title}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="settings-row">
            <span className="settings-label" id="settings-cuisines-label">Cuisines</span>
            <p className="settings-hint">
              Switch off any cuisine you never want to see. Keep at least {MIN_ENABLED_CUISINES}. {cuisinesOn} of {cuisines.length} on.
            </p>
            <details className="settings-cuisines">
              <summary>Choose cuisines</summary>
              <div className="cuisine-chip-row" role="group" aria-labelledby="settings-cuisines-label">
                {cuisines.map((cuisine) => {
                  const on = !offCuisines.includes(cuisine.id)
                  return (
                    <button
                      key={cuisine.id}
                      type="button"
                      className={`pill-tab${on ? ' pill-tab-active' : ''}`}
                      onClick={() => update({ offCuisines: toggle(offCuisines, cuisine.id) })}
                      aria-pressed={on}
                      disabled={disabled || (on && cuisinesOn <= MIN_ENABLED_CUISINES)}
                    >
                      {cuisine.name}
                    </button>
                  )
                })}
              </div>
              {offCuisines.length > 0 && (
                <button type="button" className="btn-text" onClick={() => update({ offCuisines: [] })} disabled={disabled}>
                  Switch all cuisines on
                </button>
              )}
            </details>
          </div>
        </>
      )}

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
