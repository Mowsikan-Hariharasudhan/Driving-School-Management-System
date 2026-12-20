import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, HelpCircle, Home } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function NotFoundPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="error-page-wrap">
      <div className="card error-page-card">
        <div className="error-icon-badge">
          <Compass size={30} />
        </div>
        <div className="error-code">404</div>
        <h1 className="error-page-title">Wrong Turn — Page Not Found</h1>
        <p className="error-page-desc">
          We couldn&apos;t find a route matching <code>{location.pathname}</code>. It may have been moved or the URL might be misspelled.
        </p>

        <div className="error-page-actions">
          <button type="button" className="btn" onClick={() => navigate(-1)}>
            <ArrowLeft size={14} /> Go Back
          </button>
          <Link to={user ? '/' : '/login'} className="btn btn-primary">
            <Home size={14} /> {user ? 'Back to Dashboard' : 'Go to Sign In'}
          </Link>
          <Link to="/help" className="btn">
            <HelpCircle size={14} /> Help & FAQs
          </Link>
        </div>
      </div>
    </div>
  );
}
