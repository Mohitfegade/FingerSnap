import { Component } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    }
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error('FingerSnap ErrorBoundary caught:', error, info)
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-16 text-center">
          <h1 className="text-2xl font-bold text-ink">Something went wrong</h1>
          <p className="mt-2 max-w-md text-sm text-ink-secondary">{this.state.errorMessage}</p>
          <Button
            className="mt-6"
            onClick={() => {
              this.setState({ hasError: false, errorMessage: '' })
              window.location.reload()
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reload page
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}
