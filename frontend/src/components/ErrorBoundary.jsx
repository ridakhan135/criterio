import { Component } from 'react'

// Catches render errors so one bad component doesn't blank the whole app.
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('UI error boundary caught:', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
          <h1 className="display text-2xl text-[#1e293b] mb-2">Something went wrong</h1>
          <p className="text-sm text-slate-500 mb-6 max-w-md">
            An unexpected error occurred while rendering this page. Reloading usually fixes it.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => window.location.reload()}
              className="btn-primary px-4 py-2 text-sm"
            >
              Reload
            </button>
            <button
              onClick={() => {
                this.setState({ error: null })
                window.location.href = '/jobs'
              }}
              className="btn-secondary px-4 py-2 text-sm"
            >
              Back to jobs
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
