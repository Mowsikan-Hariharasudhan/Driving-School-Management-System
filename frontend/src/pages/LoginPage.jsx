import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [email, setEmail] = useState('admin@dsms.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.role === 'admin') {
        navigate('/admin/route-allocation');
      } else if (user.role === 'instructor') {
        navigate('/instructor/dashboard');
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1e3a8a]">
            Driving School Management System
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-1">Sign in to DSMS</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-[#1e3a8a] text-white text-sm font-semibold hover:bg-blue-900 disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-200 space-y-2">
          <p className="text-xs font-medium text-slate-500">Quick-fill seed accounts:</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('admin@dsms.local');
              }}
              className="flex-1 py-1.5 px-2 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('arjun.kumar@dsms.local');
              }}
              className="flex-1 py-1.5 px-2 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
            >
              Arjun Kumar (INS001)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
