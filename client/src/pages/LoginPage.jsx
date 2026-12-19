import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Grid } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f4f5f7', display: 'flex', flexDirection: 'column' }}>
      <div className="topbar">
        <div className="brand">
          <span className="brand-mark"><Grid size={15} /></span>
          <span>firstgear</span>
        </div>
        <span style={{ fontSize: 12, opacity: 0.85 }}>FirstGear Driving School · Pune</span>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div className="card" style={{ width: '100%', maxWidth: 400, padding: 28 }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: '#1f2937' }}>Sign in to FirstGear</h1>
          <p style={{ color: '#7c8594', fontSize: 12.5, marginTop: 4, marginBottom: 18 }}>
            Enter your email and password to manage learners and users.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field">
              <label htmlFor="login-email">Email</label>
              <input
                id="login-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
                placeholder="you@firstgear.in"
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                required
                minLength={4}
                placeholder="Enter password"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy}
              style={{ justifyContent: 'center', padding: 9, marginTop: 6 }}
            >
              {busy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
