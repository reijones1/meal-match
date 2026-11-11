import { AreaNameContainer, TravelPreferenceContainer } from '../../../core/containers'
import { cuisines } from '../../../data/cuisines'
import { cuisineStyle } from '../../delivery-riso/cuisineThemes'
import RisoImage from './RisoImage'

// A single floating dish so the start page is photo-led like the rest of the design.
const HERO = cuisines.find((c) => c.name === 'Japanese') ?? cuisines[0]

function HomeScreen({ onCreateGroup, onJoinGroup, onPlaySolo, onHowItWorks }) {
  return (
    <div className="screen home-screen">
      <AreaNameContainer />
      <h1>Can't decide where to eat? Let the group vote.</h1>
      <TravelPreferenceContainer />
      <p className="subline">
        Everyone swipes on cuisines. Meal Match picks the place that's fairest on everyone's journey.
      </p>

      <div className="home-hero" style={cuisineStyle(HERO)}>
        <RisoImage cuisine={HERO} />
      </div>

      <div className="bottom-bar">
        <button type="button" className="btn btn-primary" onClick={onCreateGroup}>
          Start a group
        </button>
        <button type="button" className="btn-text" onClick={onJoinGroup}>
          Have a code? Join a group
        </button>
        <div className="text-actions">
          <button type="button" className="btn-text" onClick={onPlaySolo}>
            Play solo
          </button>
          <button type="button" className="btn-text" onClick={onHowItWorks}>
            How it works
          </button>
        </div>
      </div>
    </div>
  )
}

export default HomeScreen
