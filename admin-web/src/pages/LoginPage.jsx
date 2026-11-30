import { AlertCircle, ExternalLink, Lock, Mail, Ticket } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { isAuthenticated, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && isAuthenticated) {
    const target = location.state?.from?.pathname || '/admin/rounds';
    return <Navigate to={target} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login(email.trim(), password);
      const target = location.state?.from?.pathname || '/admin/rounds';
      navigate(target, { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.error || 'Unable to sign in. Check your credentials and server status.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-dm-navy-dark via-dm-navy to-slate-900 px-4 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border-2 border-dm-gold/70 bg-white shadow-2xl">
        {/* Golden Ticket Corporate Memo Header */}
        <div className="border-b border-dm-gold/40 bg-gradient-to-r from-dm-navy-dark to-dm-navy px-6 py-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-dm-gold-bright bg-gradient-to-br from-dm-gold-bright to-dm-gold text-dm-navy-dark shadow-lg">
            <Ticket className="h-7 w-7" />
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-dm-gold-bright">
            Dunder Mifflin Paper Company • Scranton Branch
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
            The Golden Ticket
          </h1>
          <p className="mt-1 text-xs italic text-slate-300">
            &ldquo;This time it&apos;s not a scam, it&apos;s a surprise.&rdquo;
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 p-6 sm:p-7">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <span className="text-sm font-bold text-dm-navy">Regional Management Sign-In</span>
            <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600">
              MEMO-01
            </span>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="admin-email" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Corporate Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@dundermifflin.local"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-dm-navy focus:outline-none focus:ring-2 focus:ring-dm-navy/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-dm-navy focus:outline-none focus:ring-2 focus:ring-dm-navy/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-dm-navy py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-dm-navy-light disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Authenticating...' : 'Enter Regional Management'}
          </button>

          <div className="border-t border-slate-200 pt-3 text-center">
            <a
              href="/leaderboard"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-dm-navy hover:text-dm-gold"
            >
              <span>Open Live Projector Leaderboard</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
