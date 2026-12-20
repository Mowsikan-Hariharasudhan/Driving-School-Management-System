import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-page-wrap">
          <div className="card error-page-card">
            <div className="error-icon-badge error-icon-danger">
              <AlertTriangle size={28} />
            </div>
            <h1 className="error-page-title">Something went wrong</h1>
            <p className="error-page-desc">
              An unexpected error occurred while rendering this page. You can reload or return to the dashboard.
            </p>
            {this.state.error?.message && (
              <pre className="error-detail-box">{this.state.error.message}</pre>
            )}
            <div className="error-page-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                <RotateCcw size={14} /> Reload Page
              </button>
              <a href="/" className="btn">
                <Home size={14} /> Back to Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
