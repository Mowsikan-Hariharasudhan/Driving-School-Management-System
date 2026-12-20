import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Grid } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import FaqAccordion from '../components/FaqAccordion';
import SchoolContactCard from '../components/SchoolContactCard';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [prefersWomanInstructor, setPrefersWomanInstructor] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
    <div style={{ minHeight: '100vh', background: '#f4f5f7', display: 'flex', flexDirection: 'column' }}>
      <div className="topbar">
        <div className="brand">
          <span className="brand-mark"><Grid size={15} /></span>
          <span>firstgear</span>
        </div>
        <span style={{ fontSize: 12, opacity: 0.85 }}>FirstGear Driving School · Pune</span>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px 16px 40px', gap: 24 }}>
        <div className="card" style={{ width: '100%', maxWidth: 420, padding: 28 }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: '#1f2937' }}>
            {mode === 'login' ? 'Sign in to FirstGear ERP' : 'Create Learner Account'}
          </h1>
          <p style={{ color: '#7c8594', fontSize: 12.5, marginTop: 4, marginBottom: 18 }}>
            {mode === 'login'
              ? 'Manage enquiries, lessons, licence progress, fleet and billing.'
              : 'Register to view lessons, progress and online practice tests.'}
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {mode === 'register' && (
              <>
                <div className="field">
                  <label>Full Name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Enter your full name" />
                </div>
                <div className="field">
                  <label>Phone Number</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="10-digit mobile number" />
                </div>
              </>
            )}

            <div className="field">
              <label>Email</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required placeholder="you@example.com" />
            </div>
            <div className="field">
              <label>Password</label>
              <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required minLength={mode === 'register' ? 6 : 4} placeholder="Enter password" />
            </div>

            {mode === 'register' && (
              <>
                <div className="field">
                  <label>Pickup Address (Optional)</label>
                  <input value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} placeholder="Area, Pune" />
                </div>
                <label style={{ fontSize: 12.5, color: '#4b5563', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={prefersWomanInstructor} onChange={(e) => setPrefersWomanInstructor(e.target.checked)} />
                  Prefer a woman instructor
                </label>
              </>
            )}

            <button type="submit" className="btn btn-primary" disabled={busy} style={{ justifyContent: 'center', padding: 9, marginTop: 4 }}>
              {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #f0f1f4', textAlign: 'center', fontSize: 12.5, color: '#4b5563' }}>
            {mode === 'login' ? (
              <>
                New learner?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('register'); setError(''); }}
                  style={{ background: 'none', border: 'none', color: '#624461', fontWeight: 600, cursor: 'pointer' }}
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(''); }}
                  style={{ background: 'none', border: 'none', color: '#624461', fontWeight: 600, cursor: 'pointer' }}
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>

        <div style={{ width: '100%', maxWidth: 980 }} className="grid-2">
          <FaqAccordion compact />
          <SchoolContactCard />
        </div>
      </div>
    </div>
  );
}
