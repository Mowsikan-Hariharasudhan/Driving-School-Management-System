import { Link, useNavigate } from 'react-router-dom';
import { Home, ArrowLeft, HelpCircle } from 'lucide-react';

/**
 * Custom 404 page styled to match FirstGear Driving School's brand identity.
 */
export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="state-page">
      <div className="state-card">
        {/* Clean road-sign 404 illustration */}
        <svg className="notfound-svg" viewBox="0 0 220 110" fill="none" aria-hidden="true">
          <rect x="18" y="84" width="184" height="12" rx="6" fill="#3a2839" />
          <line x1="30" y1="90" x2="190" y2="90" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeDasharray="10 10" />
          <rect x="108" y="34" width="5" height="50" rx="2" fill="#6b7280" />
          <polygon points="110.5,8 148,46 110.5,84 73,46" fill="#fef3c7" stroke="#d97706" strokeWidth="3.5" strokeLinejoin="round" />
          <text x="110.5" y="53" textAnchor="middle" fontSize="22" fontWeight="800" fill="#92400e">
            404
          </text>
          <circle cx="52" cy="79" r="5" fill="#2fa86e" />
          <circle cx="168" cy="79" r="5" fill="#624461" />
        </svg>

        <h1>Looks like a wrong turn</h1>
        <p>
          The page you&apos;re looking for doesn&apos;t exist, was moved, or you don&apos;t have access to that address.
        </p>

        <div className="state-actions">
          <Link to="/" className="btn btn-primary">
            <Home size={14} /> Back to Dashboard
          </Link>
          <button type="button" className="btn" onClick={() => navigate(-1)}>
            <ArrowLeft size={14} /> Go Back
          </button>
          <Link to="/help" className="btn">
            <HelpCircle size={14} /> FAQs &amp; Contact
          </Link>
        </div>
      </div>
    </div>
  );
}
