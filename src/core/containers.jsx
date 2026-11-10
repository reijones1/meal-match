import { useDesign } from './designContext'
import { useJoinForm } from './hooks/useJoinForm'
import { useLobby } from './hooks/useLobby'
import { useGroupSwipe } from './hooks/useGroupSwipe'
import { useGroupResult } from './hooks/useGroupResult'
import { useResult } from './hooks/useResult'
import { useGroupRestaurants } from './hooks/useGroupRestaurants'
import { useSoloRestaurants } from './hooks/useSoloRestaurants'
import { useSoloSession } from './hooks/useSoloSession'
import { useAddressSearch } from './hooks/useAddressSearch'
import { useMapPicker } from './hooks/useMapPicker'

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
export const GroupSwipeContainer = connect(useGroupSwipe, 'GroupSwipe')
export const GroupResultContainer = connect(useGroupResult, 'GroupResult')
export const ResultContainer = connect(useResult, 'Result')
export const GroupRestaurantsContainer = connect(useGroupRestaurants, 'GroupRestaurants')
export const SoloRestaurantsContainer = connect(useSoloRestaurants, 'SoloRestaurants')
export const SoloContainer = connect(useSoloSession, 'Solo')
export const AddressSearchContainer = connect(useAddressSearch, 'AddressSearchTab')
export const MapPickerContainer = connect(useMapPicker, 'MapPickerTab')
