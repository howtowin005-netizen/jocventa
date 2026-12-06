import React, { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { apiRequest, setApiToken } from './lib/api';
import { ThemeProvider } from './lib/theme';
import { PublicWebsite } from './components/PublicWebsite';
import { AuthView } from './components/AuthView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { JocventaLogo } from './components/JocventaLogo';
import type { AuthUser } from './types';

type AppRoute = 'public' | 'auth' | 'dashboard';

function AppShell() {
  const [route, setRoute] = useState<AppRoute>('public');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [referralCode, setReferralCode] = useState('');
  const [preselectedPlanId, setPreselectedPlanId] = useState<number | null>(null);
  const [customerInitialTab, setCustomerInitialTab] = useState<'overview' | 'membership' | 'tasks'>('overview');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);

  const refreshUser = async () => {
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/me');
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) {
      setReferralCode(ref.toUpperCase());
    }

    refreshUser()
      .then((u) => {
        if (u) {
          setRoute('dashboard');
        } else if (ref) {
          setAuthMode('register');
          setRoute('auth');
        }
      })
      .finally(() => setBooting(false));
  }, []);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setApiToken(null);
    setUser(null);
    setRoute('public');
  };

  const handleSelectPlanToJoin = (planId: number) => {
    setPreselectedPlanId(planId);
    setCustomerInitialTab('membership');
    if (user) {
      setRoute('dashboard');
    } else {
      setAuthMode('register');
      setRoute('auth');
    }
  };

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3.5 bg-[#FAFAFA] text-zinc-950 dark:bg-[#050506] dark:text-zinc-50">
        <JocventaLogo size="lg" />
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-950 dark:border-zinc-800 dark:border-t-white" />
        <p className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
          Loading Jocventa
        </p>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      {route === 'public' && (
        <motion.div
          key="route-public"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <PublicWebsite
            currentUser={user}
            onNavigateAuth={(mode) => {
              setAuthMode(mode);
              setRoute('auth');
            }}
            onOpenDashboard={(targetTab = 'overview') => {
              setPreselectedPlanId(null);
              setCustomerInitialTab(targetTab);
              setRoute('dashboard');
            }}
            onSelectPlanToJoin={handleSelectPlanToJoin}
          />
        </motion.div>
      )}

      {route === 'auth' && (
        <motion.div
          key="route-auth"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
        >
          <AuthView
            initialMode={authMode}
            initialReferralCode={referralCode}
            onSuccess={(loggedInUser) => {
              setUser(loggedInUser);
              setRoute('dashboard');
            }}
            onBackPublic={() => setRoute('public')}
          />
        </motion.div>
      )}

      {route === 'dashboard' && user && (
        <motion.div
          key={`route-dashboard-${user.role}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {user.role === 'admin' ? (
            <AdminDashboard
              user={user}
              onLogout={handleLogout}
              onBackPublic={() => setRoute('public')}
            />
          ) : (
            <CustomerDashboard
              user={user}
              initialTab={preselectedPlanId ? 'membership' : customerInitialTab}
              preselectedPlanId={preselectedPlanId}
              onUserRefresh={refreshUser}
              onLogout={handleLogout}
              onBackPublic={() => setRoute('public')}
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <AppShell />
      </MotionConfig>
    </ThemeProvider>
  );
}
