// Catches anything thrown while drawing the app and shows the "can't start" screen, so the page is
// never blank. The error and React's component stack go to that screen, which logs the error next
// to its reference and puts a privacy-safe summary in the details (error-report.ts).

import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Unavailable } from './Unavailable'

interface State {
  failed: boolean
  error: unknown
  componentStack: string | null | undefined
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false, error: undefined, componentStack: undefined }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failed: true, error }
  }

  componentDidCatch(_error: unknown, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack })
  }

  render() {
    const { failed, error, componentStack } = this.state
    return failed ? (
      <Unavailable kind="crash" error={error} componentStack={componentStack} />
    ) : (
      this.props.children
    )
  }
}
