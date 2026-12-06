import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, ShieldAlert, UserPlus } from 'lucide-react';
import { apiRequest, setApiToken } from '../lib/api';
import { ThemeToggleButton } from '../lib/theme';
import { FadeSection, LuxuryCard, RevealText } from './MotionPrimitives';
import { JocventaLogo } from './JocventaLogo';
import type { AuthUser } from '../types';

export function AuthView({
  initialMode = 'login',
  initialReferralCode = '',
  onSuccess,
  onBackPublic,
}: {
  initialMode?: 'login' | 'register';
  initialReferralCode?: string;
  onSuccess: (user: AuthUser) => void;
  onBackPublic: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'register' | 'admin_setup'>(initialMode);
  const [adminInitialized, setAdminInitialized] = useState<boolean>(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regReferralCode, setRegReferralCode] = useState(initialReferralCode);

  // First-run admin claim fields
  const [admName, setAdmName] = useState('Platform Administrator');
  const [admEmail, setAdmEmail] = useState('');
  const [admPassword, setAdmPassword] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialReferralCode) {
      setRegReferralCode(initialReferralCode);
      setMode('register');
    }
  }, [initialReferralCode]);

  useEffect(() => {
    apiRequest<{ adminInitialized: boolean }>('/api/auth/status')
      .then((res) => setAdminInitialized(res.adminInitialized))
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setApiToken(res.token);
      onSuccess(res.user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: regName,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
          referralCode: regReferralCode,
        }),
      });
      setApiToken(res.token);
      onSuccess(res.user);
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/admin-setup', {
        method: 'POST',
        body: JSON.stringify({
          fullName: admName,
          email: admEmail,
          password: admPassword,
        }),
      });
      setApiToken(res.token);
      onSuccess(res.user);
    } catch (err: any) {
      setError(err.message || 'Admin initialization failed.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-white';

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 py-8 transition-colors duration-200 dark:bg-[#050506] sm:px-6 lg:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 fintech-grid-light dark:fintech-grid-dark opacity-60"
      />
      <div className="relative w-full max-w-md">
        <div className="mb-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Jocventa</span>
          </button>
          <ThemeToggleButton />
        </div>

        <FadeSection>
          <LuxuryCard className="p-6 sm:p-8">
            <div className="mb-6">
              <div className="mb-4">
                <JocventaLogo size="md" showText text="Jocventa" />
              </div>
              <RevealText as="h1" className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
                {mode === 'login' && 'Sign in to Jocventa'}
                {mode === 'register' && 'Create Customer Account'}
                {mode === 'admin_setup' && 'Initialize Administrator Access'}
              </RevealText>
              <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                {mode === 'login' && 'Access your memberships, tasks, rewards, and wallet ledger.'}
                {mode === 'register' && 'Register to select a membership tier and participate in campaigns.'}
                {mode === 'admin_setup' &&
                  'First-run setup: claim the primary platform administrator account. This locks permanently once claimed.'}
              </p>
            </div>

            {/* Segmented Mode Switcher */}
            <div className="mb-6 flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                Register
              </button>
              {!adminInitialized && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('admin_setup');
                    setError('');
                  }}
                  className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'admin_setup'
                      ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-amber-700 hover:text-zinc-950 dark:text-amber-400 dark:hover:text-white'
                  }`}
                >
                  Admin Setup
                </button>
              )}
            </div>

            {error && (
              <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                        className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Password (minimum 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Referral Code (optional)
                  </label>
                  <input
                    type="text"
                    value={regReferralCode}
                    onChange={(e) => setRegReferralCode(e.target.value.toUpperCase())}
                    className={`${inputClass} font-mono-tabular uppercase`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
                </button>
              </form>
            )}

            {mode === 'admin_setup' && !adminInitialized && (
              <form onSubmit={handleAdminSetup} className="space-y-4">
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    No administrator account exists yet. Create your initial admin credentials below. Once created, this setup tab disappears permanently.
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    required
                    value={admName}
                    onChange={(e) => setAdmName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Administrator Email
                  </label>
                  <input
                    type="email"
                    required
                    value={admEmail}
                    onChange={(e) => setAdmEmail(e.target.value)}
                    placeholder="admin@fogypay.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Administrator Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={admPassword}
                    onChange={(e) => setAdmPassword(e.target.value)}
                    placeholder="Choose a secure password"
                    className={inputClass}
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{loading ? 'Initializing...' : 'Claim Admin Access'}</span>
                </button>
              </form>
            )}
          </LuxuryCard>
        </FadeSection>
      </div>
    </div>
  );
}
