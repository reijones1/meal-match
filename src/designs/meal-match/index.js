import meta from './meta'
import fonts from './fonts'
import tokens from './tokens.css?inline'
import styles from './styles.css?inline'
import map from './map'
import * as icons from './screens/icons'
import screens from './screens'

// Everything the lab needs to render this design. CSS is imported as text and only injected
// while the design is selected, so designs never leak styles into each other.
export default { ...meta, fonts, css: [tokens, styles], map, icons, screens }
