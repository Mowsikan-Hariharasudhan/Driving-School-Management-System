import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  Phone,
  MapPin,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

function DrivingSceneIllustration() {
  return (
    <svg className="nwx-scene" viewBox="0 0 560 360" fill="none" role="img" aria-label="Animated driving school scene">
      {/* Soft clouds */}
      <g className="nwx-cloud c1">
        <path d="M70 76h54a14 14 0 0 0 0-28 20 20 0 0 0-38-6 16 16 0 0 0-16 34Z" fill="#e8edf3" />
      </g>
      <g className="nwx-cloud c2">
        <path d="M360 102h46a12 12 0 0 0 0-24 16 16 0 0 0-30-5 13 13 0 0 0-16 29Z" fill="#edf1f6" />
      </g>

      {/* Subtle distant city skyline (NWORX airy aesthetic) */}
      <g fill="#ebf0f5">
        <rect x="48" y="168" width="42" height="92" rx="4" />
        <rect x="98" y="138" width="52" height="122" rx="4" />
        <rect x="160" y="182" width="38" height="78" rx="4" />
        <rect x="260" y="150" width="56" height="110" rx="4" />
        <rect x="326" y="176" width="44" height="84" rx="4" />
        <rect x="380" y="132" width="60" height="128" rx="4" />
        <rect x="450" y="164" width="48" height="96" rx="4" />
      </g>

      {/* Minimalist trees & road sign */}
      <g>
        <rect x="76" y="220" width="5" height="40" rx="2" fill="#8b9ab0" />
        <circle cx="78.5" cy="208" r="19" fill="#bce5cf" />
        <circle cx="91" cy="214" r="12" fill="#9bd8b9" />
      </g>
      <g>
        <rect x="486" y="216" width="5" height="44" rx="2" fill="#8b9ab0" />
        <circle cx="488.5" cy="204" r="20" fill="#bce5cf" />
      </g>
      {/* Traffic Signal Post */}
      <g>
        <rect x="422" y="198" width="4" height="62" rx="2" fill="#4b5563" />
        <rect x="415" y="186" width="18" height="36" rx="5" fill="#2d1e2c" />
        <circle cx="424" cy="195" r="3.2" fill="#e76565" />
        <circle cx="424" cy="204" r="3.2" fill="#f2b43b" />
        <circle cx="424" cy="213" r="3.2" fill="#2fa86e" className="nwx-signal-green" />
      </g>

      {/* Road Base */}
      <rect x="20" y="258" width="520" height="42" rx="8" fill="#3a2839" />
      <rect x="20" y="294" width="520" height="6" rx="3" fill="#2a1c29" />
      {/* Scrolling Dashed Center Line */}
      <line
        x1="34"
        y1="278"
        x2="526"
        y2="278"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="2.5"
        strokeDasharray="16 14"
        className="nwx-road-dash"
      />

      {/* Animated Vehicle 1 — Car (Plum & White) */}
      <g className="nwx-veh nwx-car">
        <path
          d="M14 252h78v-11c0-5-3-8-8-9l-14-2.5-11-12.5a8 8 0 0 0-6-2.8H30a8 8 0 0 0-6.5 3.3L15 231l-4 2.5A6 6 0 0 0 8 238.7V249a3 3 0 0 0 3 3h3Z"
          fill="#624461"
        />
        <path d="M31 219h20l8 11H24l7-11Z" fill="#dfe8f2" />
        <rect x="44" y="218" width="3" height="12" fill="#624461" />
        <circle cx="29" cy="252" r="8.5" fill="#1f2937" stroke="#f8fafc" strokeWidth="2.5" />
        <circle cx="75" cy="252" r="8.5" fill="#1f2937" stroke="#f8fafc" strokeWidth="2.5" />
        <rect x="86" y="238" width="7" height="4" rx="2" fill="#fde68a" />
      </g>

      {/* Animated Vehicle 2 — Bike / Motorcycle (Emerald) */}
      <g className="nwx-veh nwx-bike">
        <circle cx="20" cy="253" r="8.5" stroke="#1f2937" strokeWidth="3" fill="#f8fafc" />
        <circle cx="62" cy="253" r="8.5" stroke="#1f2937" strokeWidth="3" fill="#f8fafc" />
        <path d="M20 253l14-16h16l12 16M34 237l-4-7h10M48 237l6-11h6" stroke="#2fa86e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M28 234h19l5 6H35l-7-6Z" fill="#624461" />
        <circle cx="64" cy="233" r="3" fill="#fde68a" />
      </g>

      {/* Animated Vehicle 3 — Scooty (Amber & Plum) */}
      <g className="nwx-veh nwx-scooty">
        <circle cx="18" cy="254" r="7.5" fill="#1f2937" stroke="#f8fafc" strokeWidth="2.5" />
        <circle cx="54" cy="254" r="7.5" fill="#1f2937" stroke="#f8fafc" strokeWidth="2.5" />
        <path
          d="M12 248c0-8 6-13 14-13h8c4 0 6 3 6 6v6h9l4-18h7l-1.5 6h-3l-3.5 14a7 7 0 0 1-6.5 4.8H18a6 6 0 0 1-6-5.8Z"
          fill="#f2b43b"
        />
        <rect x="20" y="232" width="14" height="4" rx="2" fill="#3a2839" />
        <circle cx="57" cy="233" r="2.8" fill="#fff7d6" />
      </g>
    </svg>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [prefersWomanInstructor, setPrefersWomanInstructor] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        navigate('/');
      } else {
        const res = await api.post('/auth/register', {
          name,
          email,
          phone,
          password,
          pickupAddress,
          prefersWomanInstructor,
        });
        localStorage.setItem('firstgear_token', res.token);
        window.location.href = '/';
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nwx-shell">
      {/* LEFT PANEL — Light Minimalist Illustration + Animated Vehicles */}
      <aside className="nwx-left">
        <div className="nwx-brand">
          first<span className="nwx-gear">gear</span>
        </div>

        <div className="nwx-scene-wrap">
          <DrivingSceneIllustration />
          
        </div>
      </aside>

      {/* RIGHT PANEL — Pure White Clean Auth Form */}
      <main className="nwx-right">
        <div className="nwx-form-card">
          <h1>{mode === 'login' ? 'Welcome to FirstGear' : 'Create Learner Account'}</h1>
          <p className="nwx-sub">
            {mode === 'login'
              ? 'An integrated driving school management platform'
              : 'Register to track your lessons, progress, and practice tests'}
          </p>

          {/* NWORX-style underline tabs */}
          <div className="nwx-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`nwx-tab${mode === 'login' ? ' active' : ''}`}
              onClick={() => switchMode('login')}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`nwx-tab${mode === 'register' ? ' active' : ''}`}
              onClick={() => switchMode('register')}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="nwx-form">
            {mode === 'register' && (
              <div className="auth-two-col">
                <div className="nwx-field">
                  <label htmlFor="nwx-name">Full Name</label>
                  <div className="nwx-input-wrap">
                    <User size={15} className="auth-input-icon" />
                    <input id="nwx-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Aarav Menon" />
                  </div>
                </div>
                <div className="nwx-field">
                  <label htmlFor="nwx-phone">Phone</label>
                  <div className="nwx-input-wrap">
                    <Phone size={15} className="auth-input-icon" />
                    <input id="nwx-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" />
                  </div>
                </div>
              </div>
            )}

            <div className="nwx-field">
              <label htmlFor="nwx-email">Email address</label>
              <div className="nwx-input-wrap">
                <Mail size={15} className="auth-input-icon" />
                <input
                  id="nwx-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@firstgear.in"
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="nwx-field">
              <label htmlFor="nwx-password">Password</label>
              <div className="nwx-input-wrap">
                <Lock size={15} className="auth-input-icon" />
                <input
                  id="nwx-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 6 : 4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  style={{ paddingRight: 38 }}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div className="nwx-field">
                  <label htmlFor="nwx-pickup">Pickup address <span style={{ color: '#9ca3af', fontWeight: 400 }}>(optional)</span></label>
                  <div className="nwx-input-wrap">
                    <MapPin size={15} className="auth-input-icon" />
                    <input id="nwx-pickup" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} placeholder="Area, Pune" />
                  </div>
                </div>
                <label className="auth-checkbox">
                  <input type="checkbox" checked={prefersWomanInstructor} onChange={(e) => setPrefersWomanInstructor(e.target.checked)} />
                  <span>Prefer a woman instructor</span>
                </label>
              </>
            )}

            <button type="submit" className="nwx-submit" disabled={busy}>
              {busy ? (mode === 'login' ? 'Signing in...' : 'Creating account...') : (mode === 'login' ? 'Sign in' : 'Create account')}
            </button>
          </form>

          <div className="nwx-switch">
            {mode === 'login' ? (
              <>First time here? <button type="button" onClick={() => switchMode('register')}>Sign up</button> instead.</>
            ) : (
              <>Already registered? <button type="button" onClick={() => switchMode('login')}>Sign in</button> instead.</>
            )}
          </div>
          <div style={{ marginTop: 14, fontSize: 12, color: '#6b7280' }}>
            Need assistance? <Link to="/help" style={{ color: '#624461', fontWeight: 600, textDecoration: 'none' }}>FAQs &amp; Contact FirstGear</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
