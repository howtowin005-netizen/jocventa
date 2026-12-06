import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  Award,
  BarChart3,
  CheckSquare,
  CreditCard,
  FolderKanban,
  Gift,
  ListChecks,
  LogOut,
  Menu,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../lib/api';
import { ThemeToggleButton } from '../lib/theme';
import { FadeSection } from './MotionPrimitives';
import { JocventaLogo } from './JocventaLogo';
import { AdminAnalyticsPanel } from './admin/AdminAnalyticsPanel';
import {
  AdminDailyRewardsPanel,
  AdminMembershipsPanel,
  AdminReferralsPanel,
} from './admin/AdminMembershipsAndRewards';
import {
  AdminCategoriesPanel,
  AdminSubmissionsPanel,
  AdminTaskCatalogPanel,
} from './admin/AdminTasksPanel';
import {
  AdminCustomersPanel,
  AdminDepositsPanel,
  AdminLogsPanel,
  AdminPaymentAccountsPanel,
  AdminPlatformSettingsPanel,
  AdminWithdrawalsPanel,
} from './admin/AdminFinanceAndSettings';
import type { AuthUser } from '../types';

export type AdminTab =
  | 'analytics'
  | 'memberships'
  | 'customers'
  | 'referrals'
  | 'daily-rewards'
  | 'categories'
  | 'tasks'
  | 'submissions'
  | 'deposits'
  | 'withdrawals'
  | 'wallet-points'
  | 'payment-accounts'
  | 'logs'
  | 'settings';

export function AdminDashboard({
  user,
  onLogout,
  onBackPublic,
}: {
  user: AuthUser;
  onLogout: () => void;
  onBackPublic: () => void;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingCounts, setPendingCounts] = useState<Record<string, number>>({});

  const refreshCounts = () => {
    apiRequest<{ pendingCounts: Record<string, number> }>('/api/admin/analytics')
      .then((res) => setPendingCounts(res.pendingCounts || {}))
      .catch(() => {});
  };

  useEffect(() => {
    refreshCounts();
  }, []);

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; badgeKey?: string }> = [
    { id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'memberships', label: 'Memberships', icon: <Award className="h-4 w-4" />, badgeKey: 'memberships' },
    { id: 'customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
    { id: 'referrals', label: 'Referrals', icon: <Users className="h-4 w-4" />, badgeKey: 'referrals' },
    { id: 'daily-rewards', label: 'Daily Rewards', icon: <Gift className="h-4 w-4" /> },
    { id: 'categories', label: 'Task Categories', icon: <FolderKanban className="h-4 w-4" /> },
    { id: 'tasks', label: 'Task Management', icon: <ListChecks className="h-4 w-4" /> },
    { id: 'submissions', label: 'Task Submissions', icon: <CheckSquare className="h-4 w-4" />, badgeKey: 'taskSubmissions' },
    { id: 'deposits', label: 'Deposits', icon: <ArrowDownToLine className="h-4 w-4" />, badgeKey: 'deposits' },
    { id: 'withdrawals', label: 'Withdrawals', icon: <ArrowUpFromLine className="h-4 w-4" />, badgeKey: 'withdrawals' },
    { id: 'wallet-points', label: 'Wallet & Points', icon: <Wallet className="h-4 w-4" /> },
    { id: 'payment-accounts', label: 'Payment Accounts', icon: <CreditCard className="h-4 w-4" /> },
    { id: 'logs', label: 'Activity Logs', icon: <Activity className="h-4 w-4" /> },
    { id: 'settings', label: 'Platform Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 dark:bg-[#050506] dark:text-zinc-50 flex transition-colors duration-200">
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          />
        )}
      </AnimatePresence>

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-zinc-200 bg-white transition-transform duration-200 dark:border-zinc-800/90 dark:bg-[#09090B] lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-5 dark:border-zinc-800/90">
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center"
          >
            <JocventaLogo size="md" showText text="Jocventa" />
          </button>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const count = item.badgeKey ? pendingCounts[item.badgeKey] || 0 : 0;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {count > 0 && (
                  <span
                    className={`font-mono-tabular text-xs font-semibold ${
                      active ? 'text-amber-300 dark:text-amber-700' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-zinc-200 p-4 dark:border-zinc-800/90">
          <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-100">{user.fullName}</p>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{user.email}</p>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-zinc-200 bg-white/90 px-4 backdrop-blur-md dark:border-zinc-800/90 dark:bg-[#050506]/90 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open admin navigation"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-zinc-200 bg-white p-2 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onBackPublic}
              aria-label="Jocventa Home"
              className="inline-flex items-center lg:hidden"
            >
              <JocventaLogo size="sm" />
            </button>
            <span className="truncate text-sm font-medium text-zinc-500 dark:text-zinc-400">
              Admin Console <span aria-hidden="true">/</span>{' '}
              <span className="font-semibold text-zinc-950 dark:text-zinc-100">
                {navItems.find((i) => i.id === activeTab)?.label}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggleButton compact />
            <button
              type="button"
              onClick={onBackPublic}
              className="h-9 rounded-lg border border-zinc-300 bg-white px-3.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              Public Website
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            {activeTab === 'analytics' && (
              <FadeSection key="analytics">
                <AdminAnalyticsPanel onNavigateTab={setActiveTab} />
              </FadeSection>
            )}
            {activeTab === 'memberships' && (
              <FadeSection key="memberships">
                <AdminMembershipsPanel onUpdated={refreshCounts} />
              </FadeSection>
            )}
            {activeTab === 'customers' && (
              <FadeSection key="customers">
                <AdminCustomersPanel onUpdated={refreshCounts} />
              </FadeSection>
            )}
            {activeTab === 'referrals' && (
              <FadeSection key="referrals">
                <AdminReferralsPanel onUpdated={refreshCounts} />
              </FadeSection>
            )}
            {activeTab === 'daily-rewards' && (
              <FadeSection key="daily-rewards">
                <AdminDailyRewardsPanel />
              </FadeSection>
            )}
            {activeTab === 'categories' && (
              <FadeSection key="categories">
                <AdminCategoriesPanel />
              </FadeSection>
            )}
            {activeTab === 'tasks' && (
              <FadeSection key="tasks">
                <AdminTaskCatalogPanel />
              </FadeSection>
            )}
            {activeTab === 'submissions' && (
              <FadeSection key="submissions">
                <AdminSubmissionsPanel onUpdated={refreshCounts} />
              </FadeSection>
            )}
            {activeTab === 'deposits' && (
              <FadeSection key="deposits">
                <AdminDepositsPanel onUpdated={refreshCounts} />
              </FadeSection>
            )}
            {activeTab === 'withdrawals' && (
              <FadeSection key="withdrawals">
                <AdminWithdrawalsPanel onUpdated={refreshCounts} />
              </FadeSection>
            )}
            {activeTab === 'wallet-points' && (
              <FadeSection key="wallet-points">
                <AdminCustomersPanel title="Wallet & Points Management" onUpdated={refreshCounts} />
              </FadeSection>
            )}
            {activeTab === 'payment-accounts' && (
              <FadeSection key="payment-accounts">
                <AdminPaymentAccountsPanel />
              </FadeSection>
            )}
            {activeTab === 'logs' && (
              <FadeSection key="logs">
                <AdminLogsPanel />
              </FadeSection>
            )}
            {activeTab === 'settings' && (
              <FadeSection key="settings">
                <AdminPlatformSettingsPanel />
              </FadeSection>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
