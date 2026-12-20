import { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, X } from 'lucide-react';

const STORAGE_KEY = 'firstgear_cookie_consent';

export default function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  function saveConsent(choice) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ choice, updatedAt: new Date().toISOString() })
      );
    } catch {
      // Ignore storage errors in restricted environments
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <aside className="cookie-banner" role="dialog" aria-label="Cookie consent">
      <div className="cookie-banner-inner">
        <div className="cookie-banner-copy">
          <div className="cookie-banner-title">
            <Cookie size={16} />
            <span>We use cookies to keep your driving portal running smoothly</span>
          </div>
          <p className="cookie-banner-text">
            Essential cookies keep you signed in and store lesson preferences. Optional analytics cookies help FirstGear improve scheduling and practice test tools.
          </p>
          {showDetails && (
            <div className="cookie-details">
              <div>
                <ShieldCheck size={13} /> <strong>Essential:</strong> Authentication session &amp; form state (always active).
              </div>
              <div>
                <Cookie size={13} /> <strong>Analytics &amp; Preferences:</strong> Remembers UI filters and portal usage metrics.
              </div>
            </div>
          )}
        </div>

        <div className="cookie-banner-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowDetails((prev) => !prev)}
          >
            {showDetails ? 'Hide Details' : 'Preferences'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => saveConsent('essential')}
          >
            Essential Only
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => saveConsent('all')}
          >
            Accept All
          </button>
          <button
            type="button"
            className="cookie-close-btn"
            aria-label="Dismiss cookie banner"
            onClick={() => saveConsent('essential')}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
