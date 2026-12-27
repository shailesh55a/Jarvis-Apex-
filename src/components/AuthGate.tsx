import {Lock, ShieldCheck} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {apiRequest, setAuthToken} from '../lib/api';

interface AuthGateProps {
  onAuthenticated: (token: string, user: {id: number; email: string; role: string}) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({onAuthenticated}) => {
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [envPasscodeActive, setEnvPasscodeActive] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest<{needsSetup: boolean; envPasscodeActive: boolean}>('/api/auth/status')
      .then((res) => {
        setNeedsSetup(res.needsSetup);
        setEnvPasscodeActive(res.envPasscodeActive);
      })
      .catch(() => {
        setError('Unable to reach server authentication service.');
        setNeedsSetup(false);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsSetup && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const data = await apiRequest<{token: string; user: {id: number; email: string; role: string}}>(endpoint, {
        method: 'POST',
        body: JSON.stringify({email, password}),
      });
      setAuthToken(data.token);
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#0A0B0F] flex items-center justify-center p-3.5 sm:p-4 text-slate-100">
      <div className="w-full max-w-[420px] rounded-2xl border border-[#232A3B] bg-[#131722] p-5 sm:p-8 shadow-2xl shadow-black/50">
        <div className="flex items-center gap-3.5 mb-7">
          <div className="h-11 w-11 rounded-xl bg-[#6C3DF4]/15 border border-[#6C3DF4]/30 flex items-center justify-center">
            <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none">
              <path d="M18 5L30 29H24.5L18 16L11.5 29H6L18 5Z" fill="#00C896" />
              <circle cx="18" cy="25" r="2.2" fill="#6C3DF4" />
            </svg>
          </div>
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-white">
              JARVIS APEX
            </h1>
            <p className="text-xs text-slate-400">
              Quantitative Options &amp; Scalping Terminal
            </p>
          </div>
        </div>

        <div className="mb-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            {needsSetup ? <ShieldCheck className="h-4 w-4 text-[#00C896]" /> : <Lock className="h-4 w-4 text-[#6C3DF4]" />}
            <span>
              {needsSetup === null
                ? 'Checking security state...'
                : needsSetup
                  ? 'Set up your trading account'
                  : 'Welcome back'}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            {needsSetup
              ? 'Claim your local operator credentials to unlock your ₹1,00,000 paper ledger, risk limits, and tamper-evident audit trail.'
              : envPasscodeActive
                ? 'Server ADMIN_PASSCODE is active. Enter your email and configured passcode.'
                : 'Sign in to continue your paper-trading session. Session tokens stay strictly in memory.'}
          </p>
        </div>

        {needsSetup !== null && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#232A3B] bg-[#0A0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#6C3DF4] focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {envPasscodeActive ? 'Admin Passcode' : 'Password'}
              </label>
              <input
                type="password"
                required
                minLength={envPasscodeActive ? 4 : 8}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter password'}
                className="w-full rounded-xl border border-[#232A3B] bg-[#0A0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#6C3DF4] focus:outline-none transition"
              />
            </div>

            {needsSetup && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-[#232A3B] bg-[#0A0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#6C3DF4] focus:outline-none transition"
                />
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-[#FF5A5F]/30 bg-[#FF5A5F]/10 px-3.5 py-2.5 text-xs text-[#FF8A8E]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-glow-violet btn-sheen w-full rounded-xl bg-[#6C3DF4] px-4 py-3 text-sm font-semibold text-white hover:bg-[#5B2EE5] disabled:opacity-50"
            >
              {loading
                ? 'Verifying...'
                : needsSetup
                  ? 'Continue to Terminal'
                  : 'Sign In'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-[#232A3B] flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <span>Paper Capital ₹1,00,000</span>
          <span aria-hidden="true">·</span>
          <span>Fail-Closed Default</span>
        </div>
      </div>
    </div>
  );
};
