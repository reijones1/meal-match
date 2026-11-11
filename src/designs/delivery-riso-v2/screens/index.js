import { lazy } from 'react'
import Chrome, { HelpFallback, RemovedFromGroup } from './Chrome'
import HomeScreen from './HomeScreen'
import JoinGroupScreen from './JoinGroupScreen'
import LobbyScreen from './LobbyScreen'
import GroupSwipeScreen from './GroupSwipeScreen'
import SoloScreen from './Solo'
import GroupResultsScreen from './GroupResultsScreen'
import ResultScreen from './ResultScreen'
import GroupRestaurantResults from './GroupRestaurantResults'
import RestaurantResults from './RestaurantResults'
import RestaurantCard from './RestaurantCard'
import { AddressSearchTab, MapPickerTab } from './AdjustSearchAreaPanel'
import { GroupTravelChips, HomeLocation, LobbyMap, TravelPreferenceChips, VoteSummary } from './Extras'

// Every screen the shared router and containers ask a design for. Names must match
// core/Router.jsx and core/containers.jsx; a design can import another design's screen here.
export default {
  Chrome,
  RemovedFromGroup,
  Home: HomeScreen,
  // Loaded only when opened, so its text and screenshots stay out of the main bundle.
  Help: lazy(() => import('./HowItWorksScreen')),
  HelpFallback,
  Join: JoinGroupScreen,
  Lobby: LobbyScreen,
  GroupSwipe: GroupSwipeScreen,
  Solo: SoloScreen,
  GroupResult: GroupResultsScreen,
  Result: ResultScreen,
  GroupRestaurants: GroupRestaurantResults,
  SoloRestaurants: RestaurantResults,
  RestaurantCard,
  AddressSearchTab,
  MapPickerTab,
  // Lab-only extras rendered by this design (see core/containers.jsx)
  HomeLocation,
  TravelPreferenceChips,
  GroupTravelChips,
  LobbyMap,
  VoteSummary,
}
