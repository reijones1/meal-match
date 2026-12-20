import { Component } from 'react'

// If a map ever throws while drawing, show the fallback instead of letting React blank the whole
// screen. The group still works without the map.
export default class MapErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('The map crashed:', error)
    this.props.onError?.()
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
