import { useDesign } from './designContext'
import { useInvite } from './hooks/useInvite'
import { useJoinForm } from './hooks/useJoinForm'
import { useLobby } from './hooks/useLobby'
import { useLobbyMap } from './hooks/useLobbyMap'
import { useGroupSwipe } from './hooks/useGroupSwipe'
import { useGroupResult } from './hooks/useGroupResult'
import { useResult } from './hooks/useResult'
import { useGroupRestaurants } from './hooks/useGroupRestaurants'
import { useSoloRestaurants } from './hooks/useSoloRestaurants'
import { useSoloSession } from './hooks/useSoloSession'
import { useAddressSearch } from './hooks/useAddressSearch'
import { useMapPicker } from './hooks/useMapPicker'
import { useAreaName } from './hooks/lab/useAreaName'
import { useTravelPreference } from './hooks/lab/useTravelPreference'
import { useVoteSummary } from './hooks/lab/useVoteSummary'
import { useGroupTravelMode } from './hooks/lab/useGroupTravelMode'

// A container runs a shared hook (all the logic: state, Supabase, timers, API calls) and hands
// its result to the selected design's screen of the same name. The hook lives in the container,
// so switching designs mid-flow keeps the state; only the presentation changes.
function connect(useLogic, screenName) {
  // oxlint-disable-next-line react/only-export-components -- built by a factory; exported below
  function Container(props) {
    const logic = useLogic(props)
    const Screen = useDesign().screens[screenName]
    return <Screen {...props} {...logic} />
  }
  Container.displayName = `${screenName}Container`
  return Container
}

export const JoinContainer = connect(useJoinForm, 'Join')
export const LobbyContainer = connect(useLobby, 'Lobby')
export const LobbyMapContainer = connect(useLobbyMap, 'LobbyMap')
export const InviteContainer = connect(useInvite, 'InviteFriends')
export const GroupSwipeContainer = connect(useGroupSwipe, 'GroupSwipe')
export const GroupResultContainer = connect(useGroupResult, 'GroupResult')
export const ResultContainer = connect(useResult, 'Result')
export const GroupRestaurantsContainer = connect(useGroupRestaurants, 'GroupRestaurants')
export const SoloRestaurantsContainer = connect(useSoloRestaurants, 'SoloRestaurants')
export const SoloContainer = connect(useSoloSession, 'Solo')
export const AddressSearchContainer = connect(useAddressSearch, 'AddressSearchTab')
export const MapPickerContainer = connect(useMapPicker, 'MapPickerTab')

// LAB ONLY: extras a design can render if it wants them (design 4 does). A design that doesn't
// render these containers never runs their hooks.
export const AreaNameContainer = connect(useAreaName, 'HomeLocation')
export const TravelPreferenceContainer = connect(useTravelPreference, 'TravelPreferenceChips')
export const VoteSummaryContainer = connect(useVoteSummary, 'VoteSummary')
export const GroupTravelModeContainer = connect(useGroupTravelMode, 'GroupTravelChips')
