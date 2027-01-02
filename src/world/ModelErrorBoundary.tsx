import { Component, type ReactNode } from 'react'
import {
  getFailedModelUrl,
  reportModelLoadFailure,
  useModelLoadAttempt,
} from './modelLoadFailures'

type BoundaryProps = {
  /** What the notice calls the piece whose model is inside. */
  name: string
  /** Drawn in place of a model that could not be downloaded. */
  fallback?: ReactNode
  children: ReactNode
}
type State = { error: Error | null; attempt: number }

class Boundary extends Component<BoundaryProps & { attempt: number }, State> {
  state: State = { error: null, attempt: this.props.attempt }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  static getDerivedStateFromProps(props: { attempt: number }, state: State) {
    return props.attempt === state.attempt
      ? null
      : { error: null, attempt: props.attempt }
  }

  componentDidCatch(error: Error) {
    reportModelLoadFailure(error, this.props.name)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    // Anything but a failed download is a bug: let the app's boundary have it.
    if (!getFailedModelUrl(error)) throw error
    return this.props.fallback ?? null
  }
}

/** Keeps a model that can't be downloaded from taking down the whole app. */
export function ModelErrorBoundary(props: BoundaryProps) {
  const attempt = useModelLoadAttempt((s) => s.attempt)
  return <Boundary {...props} attempt={attempt} />
}
