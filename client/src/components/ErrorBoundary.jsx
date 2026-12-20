import { Component } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

/**
 * Catches unexpected runtime errors inside React components and renders
 * a calm, recoverable fallback screen instead of a blank page.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[UI ErrorBoundary]', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="state-page">
        <div className="state-card">
          <div className="state-icon-badge danger">
            <AlertTriangle size={28} />
          </div>
          <h1>Something went wrong</h1>
          <p>
            An unexpected error interrupted this screen. Your data is safe — try reloading or return to the dashboard.
          </p>
          {this.state.error?.message && (
            <div className="state-error-detail">{this.state.error.message}</div>
          )}
          <div className="state-actions">
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              <RefreshCw size={14} /> Reload Page
            </button>
            <button type="button" className="btn" onClick={this.handleReset}>
              <Home size={14} /> Go to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }
}
