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
    <div className="min-h-screen w-full bg-[#F6F7F9] flex items-center justify-center p-4 text-[#1B2430]">
      <div className="w-full max-w-[420px] rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
        <div className="mb-7">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-[#4F46E5] text-white flex items-center justify-center font-semibold text-sm">
              JA
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[#1B2430]">
              JARVIS APEX
            </h1>
          </div>
          <p className="mt-2 text-sm text-[#5B6675]">
            Indian stock &amp; options paper-trading terminal
          </p>
        </div>

        <div className="mb-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1B2430]">
            {needsSetup ? (
              <ShieldCheck className="h-4 w-4 text-[#4F46E5]" />
            ) : (
              <Lock className="h-4 w-4 text-[#4F46E5]" />
            )}
            <span>
              {needsSetup === null
                ? 'Checking account status...'
                : needsSetup
                  ? 'Create your account'
                  : 'Sign in'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#5B6675]">
            {needsSetup
              ? 'Set up local login to access your ₹1,00,000 paper account, risk limits, and audit trail.'
              : envPasscodeActive
                ? 'Enter your email and configured admin passcode to continue.'
                : 'Sign in to continue your paper-trading session.'}
          </p>
        </div>

        {needsSetup !== null && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1B2430] mb-1.5">Email address</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#1B2430] placeholder:text-[#9CA3AF] focus:border-[#4F46E5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1B2430] mb-1.5">
                {envPasscodeActive ? 'Admin passcode' : 'Password'}
              </label>
              <input
                type="password"
                required
                minLength={envPasscodeActive ? 4 : 8}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter password'}
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#1B2430] placeholder:text-[#9CA3AF] focus:border-[#4F46E5] focus:outline-none"
              />
            </div>

            {needsSetup && (
              <div>
                <label className="block text-xs font-medium text-[#1B2430] mb-1.5">Confirm password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#1B2430] placeholder:text-[#9CA3AF] focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#DC2626]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#4F46E5] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#4338CA] disabled:opacity-50 transition-colors"
            >
              {loading
                ? 'Verifying...'
                : needsSetup
                  ? 'Continue to Terminal'
                  : 'Sign In'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-[#E5E7EB] flex items-center justify-center gap-2 text-xs text-[#5B6675]">
          <span>SIMULATED / PAPER</span>
          <span aria-hidden="true">·</span>
          <span>₹1,00,000 Paper Capital</span>
        </div>
      </div>
    </div>
  );
};
