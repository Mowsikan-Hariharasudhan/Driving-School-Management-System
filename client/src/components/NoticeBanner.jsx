import { useState } from 'react';
import { Cookie, ShieldCheck, SlidersHorizontal } from 'lucide-react';

const STORAGE_KEY = 'firstgear_cookie_consent';

function readSavedConsent() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function CookieBanner() {
  const [saved, setSaved] = useState(() => readSavedConsent());
  const [customOpen, setCustomOpen] = useState(false);
  const [preferences, setPreferences] = useState(true);

  if (saved) return null;

  function saveChoice(choice) {
    const payload = {
      essential: true,
      preferences: Boolean(choice.preferences),
      decidedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
    setSaved(payload);
  }

  return (
    <div className="cookie-banner" role="region" aria-label="Cookie preferences" style={{ zIndex: 9999 }}>
      <div className="cookie-head">
        <span className="cookie-icon"><Cookie size={16} /></span>
        <div className="cookie-copy">
          <strong>We value your privacy</strong>
          <p>
            FirstGear uses essential storage for secure login sessions and optional preferences to remember UI settings and voice options.
          </p>
        </div>
      </div>

      {customOpen && (
        <div className="cookie-prefs">
          <div className="cookie-pref-row">
            <div>
              <strong><ShieldCheck size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />Essential</strong>
              <span>Authentication token &amp; security (always active).</span>
            </div>
            <input type="checkbox" checked disabled aria-label="Essential cookies" />
          </div>
          <label className="cookie-pref-row" style={{ cursor: 'pointer' }}>
            <div>
              <strong>Preferences &amp; Voice</strong>
              <span>Remembers dashboard filters and assistant settings.</span>
            </div>
            <input
              type="checkbox"
              checked={preferences}
              onChange={(e) => setPreferences(e.target.checked)}
            />
          </label>
        </div>
      )}

      <div className="cookie-actions">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setCustomOpen((v) => !v)}
        >
          <SlidersHorizontal size={12} /> {customOpen ? 'Hide Options' : 'Customize'}
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => saveChoice({ preferences: false })}
        >
          Essential Only
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => saveChoice({ preferences: customOpen ? preferences : true })}
        >
          {customOpen ? 'Save Preferences' : 'Accept All'}
        </button>
      </div>
    </div>
  );
}
