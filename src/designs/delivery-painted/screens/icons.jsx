import {
  ArrowRight,
  Ban,
  Check,
  Clock,
  Heart,
  MapPin,
  Maximize2,
  Moon,
  Navigation,
  Settings,
  Share,
  Shuffle,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'

// One stroke icon set (Lucide) everywhere: 2px stroke, round caps and joins, colour from the
// surrounding text. Decorative: the button around an icon carries the accessible name.
const DEFAULTS = { strokeWidth: 2, 'aria-hidden': true, focusable: 'false' }

export const GearIcon = ({ size = 20, ...props }) => <Settings size={size} {...DEFAULTS} {...props} />
export const ShareIcon = ({ size = 20, ...props }) => <Share size={size} {...DEFAULTS} {...props} />
export const CloseIcon = ({ size = 20, ...props }) => <X size={size} {...DEFAULTS} {...props} />
export const DirectionsIcon = ({ size = 20, ...props }) => <Navigation size={size} {...DEFAULTS} {...props} />
export const MapPinIcon = ({ size = 20, ...props }) => <MapPin size={size} {...DEFAULTS} {...props} />
export const ClockIcon = ({ size = 20, ...props }) => <Clock size={size} {...DEFAULTS} {...props} />
export const SoundOnIcon = ({ size = 20, ...props }) => <Volume2 size={size} {...DEFAULTS} {...props} />
export const SoundOffIcon = ({ size = 20, ...props }) => <VolumeX size={size} {...DEFAULTS} {...props} />
export const ExpandIcon = ({ size = 20, ...props }) => <Maximize2 size={size} {...DEFAULTS} {...props} />
export const SunIcon = ({ size = 20, ...props }) => <Sun size={size} {...DEFAULTS} {...props} />
export const MoonIcon = ({ size = 20, ...props }) => <Moon size={size} {...DEFAULTS} {...props} />
export const CheckIcon = ({ size = 24, ...props }) => <Check size={size} {...DEFAULTS} {...props} />
export const ArrowRightIcon = ({ size = 20, ...props }) => <ArrowRight size={size} {...DEFAULTS} {...props} />
export const ShuffleIcon = ({ size = 20, ...props }) => <Shuffle size={size} {...DEFAULTS} {...props} />
export const HeartIcon = ({ size = 20, ...props }) => <Heart size={size} {...DEFAULTS} {...props} />
export const UndoIcon = ({ size = 20, ...props }) => <Undo2 size={size} {...DEFAULTS} {...props} />
export const BanIcon = ({ size = 20, ...props }) => <Ban size={size} {...DEFAULTS} {...props} />
