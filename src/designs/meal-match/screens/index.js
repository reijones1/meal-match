import { lazy } from 'react'
import Chrome, { HelpFallback, RemovedFromGroup } from './Chrome'
import HomeScreen from './HomeScreen'
import JoinGroupScreen from './JoinGroupScreen'
import LobbyScreen from './LobbyScreen'
import LobbyMap from './LobbyMap'
import InviteFriends from './InviteFriends'
import GroupSwipeScreen from './GroupSwipeScreen'
import SoloScreen from './Solo'
import GroupResultsScreen from './GroupResultsScreen'
import HeadToHead from './HeadToHead'
import ResultScreen from './ResultScreen'
import GroupRestaurantResults from './GroupRestaurantResults'
import RestaurantResults from './RestaurantResults'
import PlaceVote from '../../delivery-painted/screens/PlaceVote'
import RestaurantCard from './RestaurantCard'
import { AddressSearchTab, MapPickerTab } from './AdjustSearchAreaPanel'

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
  LobbyMap,
  InviteFriends,
  GroupSwipe: GroupSwipeScreen,
  Solo: SoloScreen,
  GroupResult: GroupResultsScreen,
  HeadToHead,
  Result: ResultScreen,
  GroupRestaurants: GroupRestaurantResults,
  PlaceVote,
  SoloRestaurants: RestaurantResults,
  RestaurantCard,
  AddressSearchTab,
  MapPickerTab,
}
