import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Award,
  Bell,
  Check,
  Copy,
  CreditCard,
  Gift,
  History,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  Settings,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import { ThemeToggleButton, useTheme } from '../lib/theme';
import { JocventaLogo } from './JocventaLogo';
import {
  AnimatedNumber,
  FadeSection,
  LuxuryCard,
  LuxurySkeleton,
  RevealText,
  StaggerGrid,
  StaggerItem,
  StatusText,
  formatDateTime,
  formatMoney,
} from './MotionPrimitives';
import { DailyRewardsPanel, useServerSyncedCountdown } from './customer/DailyRewardsPanel';
import { TasksPanel } from './customer/TasksPanel';
import { DepositsPanel, TransactionsPanel, WalletPanel, WithdrawalsPanel } from './customer/FinancePanels';
import type { AuthUser } from '../types';

export type CustomerTab =
  | 'overview'
  | 'membership'
  | 'tasks'
  | 'daily-rewards'
  | 'referrals'
  | 'wallet'
  | 'deposits'
  | 'withdrawals'
  | 'transactions'
  | 'notifications'
  | 'settings';

export function CustomerDashboard({
  user,
  initialTab = 'overview',
  preselectedPlanId = null,
  onUserRefresh,
  onLogout,
  onBackPublic,
}: {
  user: AuthUser;
  initialTab?: CustomerTab;
  preselectedPlanId?: number | null;
  onUserRefresh: () => void;
  onLogout: () => void;
  onBackPublic: () => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [activeTab, setActiveTab] = useState<CustomerTab>(initialTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Overview state
  const [dashData, setDashData] = useState<any>(null);
  const [claimingFromOverview, setClaimingFromOverview] = useState(false);

  // Membership state
  const [membershipData, setMembershipData] = useState<any>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(preselectedPlanId);
  const [payMethod, setPayMethod] = useState<'wallet' | 'easypaisa' | 'jazzcash'>('wallet');
  const [txRef, setTxRef] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [membershipFeedback, setMembershipFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Referrals state
  const [referralData, setReferralData] = useState<any>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Notifications state
  const [notifications, setNotifications] = useState<any[]>([]);

  // Settings state
  const [profileName, setProfileName] = useState(user.fullName);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [settingsFeedback, setSettingsFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadDashboard = async () => {
    const res = await apiRequest('/api/customer/dashboard');
    setDashData(res);
  };

  const loadMemberships = async () => {
    const res = await apiRequest('/api/customer/memberships');
    setMembershipData(res);
    if (!selectedPlanId && res.plans?.length) {
      setSelectedPlanId(preselectedPlanId || res.plans[0].id);
    }
  };

  const loadReferrals = async () => {
    const res = await apiRequest('/api/customer/referrals');
    setReferralData(res);
  };

  const loadNotifications = async () => {
    const res = await apiRequest<{ notifications: any[] }>('/api/customer/notifications');
    setNotifications(res.notifications || []);
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    if (activeTab === 'overview') loadDashboard();
    if (activeTab === 'membership') loadMemberships();
    if (activeTab === 'referrals') loadReferrals();
    if (activeTab === 'notifications') loadNotifications();
  }, [activeTab]);

  useEffect(() => {
    if (preselectedPlanId) {
      setSelectedPlanId(preselectedPlanId);
      setActiveTab('membership');
    }
  }, [preselectedPlanId]);

  const overviewCountdown = useServerSyncedCountdown(
    dashData?.dailyRewardState?.serverNow,
    dashData?.dailyRewardState?.nextEligibleAt
  );

  // Build real balance & reward trajectory series from customer's recent wallet ledger
  const ledgerChartSeries = useMemo(() => {
    const txs: any[] = dashData?.recentTransactions || [];
    if (!txs.length) return [];
    const chronological = [...txs].reverse();
    return chronological.map((tx, idx) => {
      const dateObj = new Date(tx.created_at);
      const label = Number.isNaN(dateObj.getTime())
        ? `#${idx + 1}`
        : dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return {
        label,
        balanceAfter: Number(tx.balance_after ?? 0),
        delta: Number(tx.amount ?? 0),
        description: tx.description,
      };
    });
  }, [dashData]);

  const handleQuickDailyClaim = async () => {
    setClaimingFromOverview(true);
    try {
      await apiRequest('/api/customer/daily-rewards/claim', { method: 'POST' });
      await loadDashboard();
      onUserRefresh();
    } catch {
      await loadDashboard();
    } finally {
      setClaimingFromOverview(false);
    }
  };

  const handlePurchaseMembership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanId) return;
    setMembershipFeedback(null);
    setPurchasing(true);
    try {
      const fd = new FormData();
      fd.append('planId', String(selectedPlanId));
      fd.append('paymentMethod', payMethod);
      if (payMethod !== 'wallet') {
        fd.append('transactionRef', txRef);
        if (screenshotFile) fd.append('screenshot', screenshotFile);
      }

      const res = await apiRequest<{ message: string; activated: boolean }>(
        '/api/customer/memberships/purchase',
        { method: 'POST', body: fd }
      );

      setMembershipFeedback({ type: 'success', text: res.message });
      setTxRef('');
      setScreenshotFile(null);
      await loadMemberships();
      await loadDashboard();
      onUserRefresh();
    } catch (err: any) {
      setMembershipFeedback({ type: 'error', text: err.message || 'Purchase failed.' });
    } finally {
      setPurchasing(false);
    }
  };

  const handleCopyReferral = () => {
    if (!referralData?.referralLink) return;
    navigator.clipboard?.writeText(referralData.referralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleMarkAllNotificationsRead = async () => {
    await apiRequest('/api/customer/notifications/read', { method: 'POST', body: JSON.stringify({}) });
    await loadNotifications();
    onUserRefresh();
  };

  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profileName,
          phone: profilePhone,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setSettingsFeedback({ type: 'success', text: 'Account settings saved.' });
      onUserRefresh();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', text: err.message || 'Could not update settings.' });
    }
  };

  const navItems: Array<{ id: CustomerTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'membership', label: 'Membership', icon: <Award className="h-4 w-4" /> },
    { id: 'tasks', label: 'Tasks', icon: <ListChecks className="h-4 w-4" /> },
    { id: 'daily-rewards', label: 'Daily Rewards', icon: <Gift className="h-4 w-4" /> },
    { id: 'referrals', label: 'Referrals', icon: <Users className="h-4 w-4" /> },
    { id: 'wallet', label: 'Wallet', icon: <Wallet className="h-4 w-4" /> },
    { id: 'deposits', label: 'Deposits', icon: <ArrowDownToLine className="h-4 w-4" /> },
    { id: 'withdrawals', label: 'Withdrawals', icon: <ArrowUpFromLine className="h-4 w-4" /> },
    { id: 'transactions', label: 'Transactions', icon: <History className="h-4 w-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const selectedPlanObj = membershipData?.plans?.find((p: any) => p.id === selectedPlanId);

  const inputCls =
    'mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-400 transition-colors';

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 dark:bg-[#050506] dark:text-zinc-50 flex transition-colors duration-200">
      {/* Mobile Sidebar Backdrop */}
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

      {/* Sidebar */}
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
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.id === 'notifications' && user.unreadNotifications > 0 && (
                  <span
                    className={`font-mono-tabular text-xs font-semibold ${
                      active ? 'text-amber-300 dark:text-amber-700' : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {user.unreadNotifications}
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

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-zinc-200 bg-white/90 px-4 backdrop-blur-md dark:border-zinc-800/90 dark:bg-[#050506]/90 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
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
              Customer Portal <span aria-hidden="true">/</span>{' '}
              <span className="font-semibold text-zinc-950 dark:text-zinc-100">
                {navItems.find((i) => i.id === activeTab)?.label}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="hidden sm:block text-right pr-1">
              <span className="block text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Wallet
              </span>
              <p className="font-mono-tabular text-sm font-bold text-zinc-950 dark:text-white">
                {formatMoney(user.walletBalance)}
              </p>
            </div>
            <ThemeToggleButton compact />
            <button
              type="button"
              aria-label="Notifications"
              onClick={() => setActiveTab('notifications')}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Bell className="h-4 w-4" />
              {user.unreadNotifications > 0 && (
                <span className="sr-only">{user.unreadNotifications} unread</span>
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            {activeTab === 'overview' && (
              <FadeSection key="overview" className="space-y-6">
                <div>
                  <RevealText as="h1" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                    Account Overview
                  </RevealText>
                  <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Real-time summary of your membership, daily rewards, tasks, referrals, and wallet balance.
                  </RevealText>
                </div>

                {/* 8 Required Dashboard Overview Cards */}
                <StaggerGrid className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StaggerItem>
                    <LuxuryCard className="p-5 h-full">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Available Balance</p>
                      <p className="mt-1.5 text-2xl font-bold text-zinc-950 dark:text-white">
                        <AnimatedNumber value={dashData?.overview?.availableToWithdraw ?? user.availableToWithdraw} prefix="$" />
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        Wallet total: {formatMoney(dashData?.overview?.walletBalance ?? user.walletBalance)}
                      </p>
                    </LuxuryCard>
                  </StaggerItem>

                  <StaggerItem>
                    <LuxuryCard className="p-5 h-full">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Pending Withdrawals</p>
                      <p className="mt-1.5 text-2xl font-bold text-amber-700 dark:text-amber-400">
                        <AnimatedNumber value={dashData?.overview?.pendingWithdrawals ?? 0} prefix="$" />
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Deducted upon paid confirmation</p>
                    </LuxuryCard>
                  </StaggerItem>

                  <StaggerItem>
                    <LuxuryCard className="p-5 h-full">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Active Membership</p>
                      <p className="mt-1.5 truncate font-display text-lg font-bold text-zinc-950 dark:text-white">
                        {dashData?.activeMembership?.plan_name || 'None Active'}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {dashData?.activeMembership
                          ? `Expires ${formatDateTime(dashData.activeMembership.expires_at)}`
                          : 'Select a plan to unlock perks'}
                      </p>
                    </LuxuryCard>
                  </StaggerItem>

                  <StaggerItem>
                    <LuxuryCard className="p-5 h-full">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Referral Commission</p>
                      <p className="mt-1.5 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                        <AnimatedNumber value={dashData?.overview?.totalReferralCommission ?? 0} prefix="$" />
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        Pending: {formatMoney(dashData?.overview?.pendingReferralCommission ?? 0)}
                      </p>
                    </LuxuryCard>
                  </StaggerItem>

                  <StaggerItem>
                    <LuxuryCard className="p-5 h-full">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Daily Rewards</p>
                      <p className="mt-1.5 text-2xl font-bold text-zinc-950 dark:text-white">
                        <AnimatedNumber value={dashData?.overview?.totalDailyRewards ?? 0} prefix="$" />
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Lifetime claimed</p>
                    </LuxuryCard>
                  </StaggerItem>

                  <StaggerItem>
                    <LuxuryCard className="p-5 h-full">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Task Rewards</p>
                      <p className="mt-1.5 text-2xl font-bold text-zinc-950 dark:text-white">
                        <AnimatedNumber value={dashData?.overview?.totalTaskRewards ?? 0} prefix="$" />
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        Pending review: {formatMoney(dashData?.overview?.pendingRewardBalance ?? 0)}
                      </p>
                    </LuxuryCard>
                  </StaggerItem>

                  <StaggerItem>
                    <LuxuryCard className="p-5 h-full">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Completed Tasks</p>
                      <p className="mt-1.5 text-2xl font-bold text-zinc-950 dark:text-white">
                        <AnimatedNumber value={dashData?.overview?.completedTasksCount ?? 0} decimals={0} />
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {dashData?.overview?.pendingSubmissionsCount ?? 0} awaiting verification
                      </p>
                    </LuxuryCard>
                  </StaggerItem>

                  <StaggerItem>
                    <LuxuryCard className="p-5 h-full">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Referrals</p>
                      <p className="mt-1.5 text-2xl font-bold text-zinc-950 dark:text-white">
                        <AnimatedNumber value={dashData?.overview?.totalReferralsCount ?? 0} decimals={0} />
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {dashData?.overview?.activatedReferralsCount ?? 0} activated members
                      </p>
                    </LuxuryCard>
                  </StaggerItem>
                </StaggerGrid>

                {/* 4 Overview Sub-Panels */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Membership Overview */}
                  <LuxuryCard className="p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                          Membership Overview
                        </h3>
                        <StatusText
                          status={
                            dashData?.activeMembership
                              ? 'active'
                              : dashData?.pendingMembership
                              ? 'pending'
                              : 'inactive'
                          }
                        />
                      </div>
                      {dashData?.activeMembership ? (
                        <div className="mt-4 space-y-2 text-sm">
                          <p className="font-semibold text-zinc-950 dark:text-zinc-100">
                            {dashData.activeMembership.plan_name}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Valid until {formatDateTime(dashData.activeMembership.expires_at)}
                          </p>
                          <ul className="mt-3 space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                            {dashData.activeMembership.benefits.slice(0, 4).map((b: string, i: number) => (
                              <li key={i} className="flex items-start gap-2">
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : dashData?.pendingMembership ? (
                        <p className="mt-4 text-sm text-amber-800 dark:text-amber-300">
                          Your purchase for {dashData.pendingMembership.plan_name} is awaiting payment verification.
                        </p>
                      ) : (
                        <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
                          No active membership plan. Activate a plan to unlock daily rewards, tasks, and referral commissions.
                        </p>
                      )}
                    </div>
                    <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => setActiveTab('membership')}
                        className="text-xs font-semibold text-zinc-950 hover:underline dark:text-zinc-100"
                      >
                        Manage Membership →
                      </button>
                    </div>
                  </LuxuryCard>

                  {/* Daily Rewards Overview */}
                  <LuxuryCard className="p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                          Daily Rewards Overview
                        </h3>
                        <span className="font-mono-tabular text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                          {dashData?.dailyRewardState?.activeMembership
                            ? overviewCountdown.secondsLeft > 0
                              ? overviewCountdown.formatted
                              : 'Ready'
                            : 'Locked'}
                        </span>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <span className="text-zinc-500 dark:text-zinc-400">Available Reward</span>
                          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-zinc-950 dark:text-white">
                            {formatMoney(dashData?.dailyRewardState?.availableReward ?? 0)}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-500 dark:text-zinc-400">Last Claim</span>
                          <p className="mt-0.5 font-medium text-zinc-950 dark:text-zinc-100">
                            {formatDateTime(dashData?.dailyRewardState?.lastClaimAt)}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
                      <button
                        type="button"
                        disabled={
                          claimingFromOverview ||
                          !dashData?.dailyRewardState?.eligible ||
                          overviewCountdown.secondsLeft > 0
                        }
                        onClick={handleQuickDailyClaim}
                        className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-500 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
                      >
                        {claimingFromOverview
                          ? 'Claiming...'
                          : overviewCountdown.secondsLeft > 0
                          ? `Wait ${overviewCountdown.formatted}`
                          : dashData?.dailyRewardState?.eligible
                          ? 'Claim Daily Reward'
                          : 'Not Eligible'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('daily-rewards')}
                        className="text-xs font-semibold text-zinc-950 hover:underline dark:text-zinc-100"
                      >
                        View Reward History →
                      </button>
                    </div>
                  </LuxuryCard>

                  {/* Referral Overview */}
                  <LuxuryCard className="p-6 flex flex-col justify-between">
                    <div>
                      <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                        Referral Overview
                      </h3>
                      {dashData?.referralSummary?.unlocked ? (
                        <div className="mt-4 space-y-3 text-sm">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">Your Referral Code</p>
                          <p className="font-mono-tabular text-base font-bold text-zinc-950 dark:text-white">
                            {dashData.referralSummary.referralCode}
                          </p>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400">
                            Invited: {dashData?.overview?.totalReferralsCount ?? 0} · Activated:{' '}
                            {dashData?.overview?.activatedReferralsCount ?? 0} · Approved Commissions:{' '}
                            {formatMoney(dashData?.overview?.totalReferralCommission ?? 0)}
                          </p>
                        </div>
                      ) : (
                        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200">
                          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>Activate a Membership Plan to Unlock Referral Rewards.</span>
                        </div>
                      )}
                    </div>
                    <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => setActiveTab('referrals')}
                        className="text-xs font-semibold text-zinc-950 hover:underline dark:text-zinc-100"
                      >
                        Open Referral Dashboard →
                      </button>
                    </div>
                  </LuxuryCard>

                  {/* Task Overview */}
                  <LuxuryCard className="p-6 flex flex-col justify-between">
                    <div>
                      <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">Task Overview</h3>
                      <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <span className="text-zinc-500 dark:text-zinc-400">Available Tasks</span>
                          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-zinc-950 dark:text-white">
                            {dashData?.overview?.availableTasksCount ?? 0}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-500 dark:text-zinc-400">Approved Rewards</span>
                          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-400">
                            {formatMoney(dashData?.overview?.totalTaskRewards ?? 0)}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-500 dark:text-zinc-400">Completed</span>
                          <p className="mt-0.5 font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                            {dashData?.overview?.completedTasksCount ?? 0}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-500 dark:text-zinc-400">Pending Review</span>
                          <p className="mt-0.5 font-mono-tabular font-semibold text-amber-700 dark:text-amber-400">
                            {dashData?.overview?.pendingSubmissionsCount ?? 0}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => setActiveTab('tasks')}
                        className="text-xs font-semibold text-zinc-950 hover:underline dark:text-zinc-100"
                      >
                        Browse Multi-Category Tasks →
                      </button>
                    </div>
                  </LuxuryCard>
                </div>

                {/* Wallet Balance Trajectory Chart */}
                <LuxuryCard className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                        Wallet Balance Trajectory
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Running wallet ledger history across deposits, claims, task credits, and withdrawals.
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Current: {formatMoney(dashData?.overview?.walletBalance ?? user.walletBalance)}
                    </span>
                  </div>

                  {ledgerChartSeries.length > 0 ? (
                    <div className="mt-4 h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={ledgerChartSeries}>
                          <defs>
                            <linearGradient id="fogyBalanceFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={isDark ? '#ffffff' : '#09090b'} stopOpacity={isDark ? 0.22 : 0.16} />
                              <stop offset="95%" stopColor={isDark ? '#ffffff' : '#09090b'} stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#27272a' : '#e4e4e7'} />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: isDark ? '#a1a1aa' : '#52525b' }}
                            stroke={isDark ? '#27272a' : '#e4e4e7'}
                          />
                          <YAxis
                            tick={{ fontSize: 11, fill: isDark ? '#a1a1aa' : '#52525b' }}
                            stroke={isDark ? '#27272a' : '#e4e4e7'}
                            tickFormatter={(v) => `$${v}`}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: isDark ? '#0c0c0e' : '#ffffff',
                              borderColor: isDark ? '#27272a' : '#e4e4e7',
                              borderRadius: '0.5rem',
                              fontSize: '12px',
                              color: isDark ? '#fafafa' : '#09090b',
                            }}
                            formatter={(val: any) => [formatMoney(val), 'Balance']}
                          />
                          <Area
                            type="monotone"
                            dataKey="balanceAfter"
                            name="Wallet Balance"
                            stroke={isDark ? '#fafafa' : '#09090b'}
                            strokeWidth={2}
                            fill="url(#fogyBalanceFill)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-lg border border-dashed border-zinc-200 px-6 py-10 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      Balance activity chart populates automatically after your first deposit, task payout, or reward claim.
                    </div>
                  )}
                </LuxuryCard>

                {/* Recent Wallet Activity */}
                <LuxuryCard className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800/90">
                    <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                      Recent Transactions
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('transactions')}
                      className="text-xs font-semibold text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                    >
                      View Full Ledger
                    </button>
                  </div>
                  {!dashData?.recentTransactions?.length ? (
                    <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      No wallet transactions yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                          {dashData.recentTransactions.map((tx: any) => (
                            <tr key={tx.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                              <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400">
                                {formatDateTime(tx.created_at)}
                              </td>
                              <td className="px-6 py-3 text-zinc-800 dark:text-zinc-200">{tx.description}</td>
                              <td
                                className={`px-6 py-3 text-right font-mono-tabular font-semibold ${
                                  Number(tx.amount) >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {Number(tx.amount) >= 0 ? '+' : ''}
                                {formatMoney(tx.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </LuxuryCard>
              </FadeSection>
            )}

            {activeTab === 'membership' && (
              <FadeSection key="membership" className="space-y-6">
                <div>
                  <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                    Membership Plans
                  </RevealText>
                  <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Purchase or upgrade a plan using your verified wallet balance or Easypaisa / JazzCash transfer.
                  </RevealText>
                </div>

                {membershipFeedback && (
                  <div
                    className={`rounded-lg border px-4 py-3 text-sm ${
                      membershipFeedback.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
                    }`}
                  >
                    {membershipFeedback.text}
                  </div>
                )}

                {membershipData?.activeMembership && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">Active Membership</p>
                        <h3 className="mt-0.5 font-display text-xl font-bold text-zinc-950 dark:text-white">
                          {membershipData.activeMembership.plan_name}
                        </h3>
                      </div>
                      <div className="text-right text-xs text-zinc-700 dark:text-zinc-300">
                        <p>Started: {formatDateTime(membershipData.activeMembership.started_at)}</p>
                        <p className="font-semibold">
                          Expires: {formatDateTime(membershipData.activeMembership.expires_at)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Plan Selection Grid */}
                {!membershipData ? (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    <LuxurySkeleton className="h-64" />
                    <LuxurySkeleton className="h-64" />
                    <LuxurySkeleton className="h-64" />
                  </div>
                ) : (
                  <StaggerGrid className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    {(membershipData?.plans || []).map((p: any) => {
                      const isSelected = selectedPlanId === p.id;
                      return (
                        <StaggerItem key={p.id}>
                          <LuxuryCard
                            interactive
                            onClick={() => setSelectedPlanId(p.id)}
                            className={`h-full cursor-pointer p-5 transition-all ${
                              isSelected
                                ? 'border-zinc-950 ring-1 ring-zinc-950 dark:border-white dark:ring-white'
                                : 'hover:border-zinc-300 dark:hover:border-zinc-700'
                            }`}
                          >
                            <div className="flex items-baseline justify-between">
                              <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">{p.name}</h3>
                              <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400">
                                {p.duration_days}d
                              </span>
                            </div>
                            <p className="mt-2 font-mono-tabular text-2xl font-bold text-zinc-950 dark:text-white">
                              {formatMoney(p.price)}
                            </p>
                            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">{p.description}</p>
                            <ul className="mt-4 space-y-1.5 border-t border-zinc-100 pt-3 text-xs text-zinc-700 dark:border-zinc-800/80 dark:text-zinc-300">
                              {p.benefits.map((b: string, i: number) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                                  <span>{b}</span>
                                </li>
                              ))}
                            </ul>
                          </LuxuryCard>
                        </StaggerItem>
                      );
                    })}
                  </StaggerGrid>
                )}

                {/* Payment Form */}
                {selectedPlanObj && (
                  <LuxuryCard className="p-6">
                    <form onSubmit={handlePurchaseMembership} className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-4 dark:border-zinc-800/80">
                        <div>
                          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                            Checkout: {selectedPlanObj.name}
                          </h3>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {payMethod === 'wallet'
                              ? 'Wallet purchases verify and activate immediately.'
                              : 'Manual transfers require payment screenshot and activate upon verification.'}
                          </p>
                        </div>
                        <p className="font-mono-tabular text-xl font-bold text-zinc-950 dark:text-white">
                          {formatMoney(selectedPlanObj.price)}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(['wallet', 'easypaisa', 'jazzcash'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPayMethod(m)}
                            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold capitalize transition-colors ${
                              payMethod === m
                                ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            <span>
                              {m === 'wallet'
                                ? `Wallet Balance (${formatMoney(user.availableToWithdraw)} avail.)`
                                : m === 'easypaisa'
                                ? 'Easypaisa'
                                : 'JazzCash'}
                            </span>
                          </button>
                        ))}
                      </div>

                      {payMethod !== 'wallet' && membershipData?.paymentAccounts?.[payMethod] && (
                        <div className="grid grid-cols-1 gap-4 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 sm:grid-cols-2">
                          <div className="space-y-1 text-xs">
                            <p className="text-zinc-500 dark:text-zinc-400">Account Holder</p>
                            <p className="font-semibold text-zinc-950 dark:text-white">
                              {membershipData.paymentAccounts[payMethod].accountName}
                            </p>
                            <p className="mt-2 text-zinc-500 dark:text-zinc-400">Account / Mobile Number</p>
                            <p className="font-mono-tabular font-bold text-zinc-950 dark:text-white">
                              {membershipData.paymentAccounts[payMethod].accountNumber}
                            </p>
                            <p className="mt-2 text-zinc-600 dark:text-zinc-400">
                              {membershipData.paymentAccounts[payMethod].instructions}
                            </p>
                          </div>
                          <div className="space-y-3">
                            <div>
                              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                Transaction Reference / TID
                              </label>
                              <input
                                type="text"
                                required
                                value={txRef}
                                onChange={(e) => setTxRef(e.target.value)}
                                placeholder="Enter TID"
                                className={`${inputCls} font-mono-tabular text-xs`}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                Payment Screenshot
                              </label>
                              <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-white px-3 py-3 text-xs text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-[#050506] dark:text-zinc-300 dark:hover:border-zinc-600">
                                <Upload className="h-4 w-4" />
                                <span className="truncate">
                                  {screenshotFile ? screenshotFile.name : 'Upload receipt screenshot'}
                                </span>
                                <input
                                  type="file"
                                  required
                                  accept="image/png,image/jpeg,image/webp,image/gif"
                                  className="sr-only"
                                  onChange={(e) => setScreenshotFile(e.target.files?.[0] || null)}
                                />
                              </label>
                            </div>
                          </div>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={purchasing}
                        className="rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                      >
                        {purchasing ? 'Processing...' : `Complete Purchase (${formatMoney(selectedPlanObj.price)})`}
                      </button>
                    </form>
                  </LuxuryCard>
                )}

                {/* Membership History */}
                <LuxuryCard className="overflow-hidden">
                  <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800/90">
                    <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                      Membership History
                    </h3>
                  </div>
                  {!membershipData?.history?.length ? (
                    <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      No membership purchases yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                            <th className="px-6 py-3">Plan</th>
                            <th className="px-6 py-3">Method</th>
                            <th className="px-6 py-3 text-right">Amount</th>
                            <th className="px-6 py-3">Status</th>
                            <th className="px-6 py-3">Expires</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                          {membershipData.history.map((m: any) => (
                            <tr key={m.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                              <td className="px-6 py-3 font-medium text-zinc-950 dark:text-zinc-100">{m.plan_name}</td>
                              <td className="px-6 py-3 capitalize text-xs text-zinc-600 dark:text-zinc-400">
                                {m.payment_method}
                              </td>
                              <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                                {formatMoney(m.payment_amount)}
                              </td>
                              <td className="px-6 py-3">
                                <StatusText status={m.status} />
                              </td>
                              <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                                {formatDateTime(m.expires_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </LuxuryCard>
              </FadeSection>
            )}

            {activeTab === 'tasks' && (
              <FadeSection key="tasks">
                <TasksPanel onBalanceUpdated={onUserRefresh} onGoMemberships={() => setActiveTab('membership')} />
              </FadeSection>
            )}

            {activeTab === 'daily-rewards' && (
              <FadeSection key="daily-rewards">
                <DailyRewardsPanel
                  onBalanceUpdated={onUserRefresh}
                  onGoMemberships={() => setActiveTab('membership')}
                />
              </FadeSection>
            )}

            {activeTab === 'referrals' && (
              <FadeSection key="referrals" className="space-y-6">
                <div>
                  <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                    Referral Program
                  </RevealText>
                  <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Earn membership-based commissions when invited users activate qualifying membership plans.
                  </RevealText>
                </div>

                {!referralData ? (
                  <LuxurySkeleton className="h-48" />
                ) : !referralData.unlocked ? (
                  <LuxuryCard className="p-8 text-center">
                    <Lock className="mx-auto h-8 w-8 text-zinc-900 dark:text-zinc-100" />
                    <h3 className="mt-3 font-display text-xl font-bold text-zinc-950 dark:text-white">
                      {referralData.lockMessage}
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
                      Your personal referral link and commission tracking remain locked until an active membership plan is verified on your account.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('membership')}
                      className="mt-5 rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      Activate Membership Plan
                    </button>
                  </LuxuryCard>
                ) : (
                  <>
                    {/* Referral Link Box */}
                    <LuxuryCard className="p-6">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Active Plan: {referralData.planCommissionConfig?.planName} · Rate:{' '}
                            {referralData.planCommissionConfig?.type === 'fixed'
                              ? `${formatMoney(referralData.planCommissionConfig?.fixedAmount)} fixed`
                              : `${referralData.planCommissionConfig?.rate}%`}
                          </p>
                          <h3 className="mt-1 font-display text-base font-bold text-zinc-950 dark:text-white">
                            Your Verified Referral Link
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyReferral}
                          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>{copiedLink ? 'Copied!' : 'Copy Referral Link'}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        readOnly
                        value={referralData.referralLink || ''}
                        className="mt-3 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 font-mono-tabular text-xs text-zinc-800 dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-200"
                      />
                    </LuxuryCard>

                    {/* Referral Stats */}
                    <StaggerGrid className="grid grid-cols-2 gap-4 lg:grid-cols-6">
                      <StaggerItem>
                        <LuxuryCard className="p-4">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Invitations</p>
                          <p className="mt-1 font-mono-tabular text-xl font-bold text-zinc-950 dark:text-white">
                            {referralData.stats.totalInvitations}
                          </p>
                        </LuxuryCard>
                      </StaggerItem>
                      <StaggerItem>
                        <LuxuryCard className="p-4">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">Registered</p>
                          <p className="mt-1 font-mono-tabular text-xl font-bold text-zinc-950 dark:text-white">
                            {referralData.stats.registeredReferrals}
                          </p>
                        </LuxuryCard>
                      </StaggerItem>
                      <StaggerItem>
                        <LuxuryCard className="p-4">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">Activated Plans</p>
                          <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-700 dark:text-emerald-400">
                            {referralData.stats.activatedMemberships}
                          </p>
                        </LuxuryCard>
                      </StaggerItem>
                      <StaggerItem>
                        <LuxuryCard className="p-4">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">Pending Comm.</p>
                          <p className="mt-1 font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-400">
                            {formatMoney(referralData.stats.pendingCommissions)}
                          </p>
                        </LuxuryCard>
                      </StaggerItem>
                      <StaggerItem>
                        <LuxuryCard className="p-4">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">Approved Comm.</p>
                          <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-700 dark:text-emerald-400">
                            {formatMoney(referralData.stats.approvedCommissions)}
                          </p>
                        </LuxuryCard>
                      </StaggerItem>
                      <StaggerItem>
                        <LuxuryCard className="p-4">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">Rejected Comm.</p>
                          <p className="mt-1 font-mono-tabular text-xl font-bold text-rose-700 dark:text-rose-400">
                            {formatMoney(referralData.stats.rejectedCommissions)}
                          </p>
                        </LuxuryCard>
                      </StaggerItem>
                    </StaggerGrid>

                    {/* Invited Users Table */}
                    <LuxuryCard className="overflow-hidden">
                      <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800/90">
                        <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                          Invited Customers
                        </h3>
                      </div>
                      {!referralData.referralsList.length ? (
                        <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                          No users have registered through your link yet.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                                <th className="px-6 py-3">Customer</th>
                                <th className="px-6 py-3">Registered</th>
                                <th className="px-6 py-3">Active Membership</th>
                                <th className="px-6 py-3">Membership Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                              {referralData.referralsList.map((r: any) => (
                                <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                                  <td className="px-6 py-3 font-medium text-zinc-950 dark:text-zinc-100">
                                    {r.fullName}
                                  </td>
                                  <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                                    {formatDateTime(r.createdAt)}
                                  </td>
                                  <td className="px-6 py-3 text-zinc-700 dark:text-zinc-300">
                                    {r.activePlanName || 'Not activated'}
                                  </td>
                                  <td className="px-6 py-3">
                                    <StatusText status={r.latestMembershipStatus} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </LuxuryCard>

                    {/* Commission History */}
                    <LuxuryCard className="overflow-hidden">
                      <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800/90">
                        <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                          Commission History
                        </h3>
                      </div>
                      {!referralData.commissionHistory.length ? (
                        <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                          Commissions appear once an invited customer activates a qualifying membership.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                                <th className="px-6 py-3">Date</th>
                                <th className="px-6 py-3">Referred Member</th>
                                <th className="px-6 py-3">Plan Purchased</th>
                                <th className="px-6 py-3 text-right">Purchase</th>
                                <th className="px-6 py-3 text-right">Commission</th>
                                <th className="px-6 py-3">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                              {referralData.commissionHistory.map((c: any) => (
                                <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                                  <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                                    {formatDateTime(c.created_at)}
                                  </td>
                                  <td className="px-6 py-3 font-medium text-zinc-950 dark:text-zinc-100">
                                    {c.referred_user_name}
                                  </td>
                                  <td className="px-6 py-3 text-xs text-zinc-700 dark:text-zinc-300">
                                    {c.referred_plan_name}
                                  </td>
                                  <td className="px-6 py-3 text-right font-mono-tabular text-zinc-700 dark:text-zinc-300">
                                    {formatMoney(c.purchase_amount)}
                                  </td>
                                  <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                                    {formatMoney(c.commission_amount)}
                                  </td>
                                  <td className="px-6 py-3">
                                    <StatusText status={c.status} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </LuxuryCard>
                  </>
                )}
              </FadeSection>
            )}

            {activeTab === 'wallet' && (
              <FadeSection key="wallet">
                <WalletPanel onBalanceUpdated={onUserRefresh} onNavigate={(t) => setActiveTab(t)} />
              </FadeSection>
            )}

            {activeTab === 'deposits' && (
              <FadeSection key="deposits">
                <DepositsPanel />
              </FadeSection>
            )}

            {activeTab === 'withdrawals' && (
              <FadeSection key="withdrawals">
                <WithdrawalsPanel onBalanceUpdated={onUserRefresh} />
              </FadeSection>
            )}

            {activeTab === 'transactions' && (
              <FadeSection key="transactions">
                <TransactionsPanel />
              </FadeSection>
            )}

            {activeTab === 'notifications' && (
              <FadeSection key="notifications" className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                      Notifications
                    </RevealText>
                    <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Account activity, verification updates, and payouts.
                    </RevealText>
                  </div>
                  <button
                    type="button"
                    onClick={handleMarkAllNotificationsRead}
                    className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Mark All Read
                  </button>
                </div>

                <LuxuryCard className="divide-y divide-zinc-200 overflow-hidden dark:divide-zinc-800/80">
                  {notifications.length === 0 ? (
                    <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`px-6 py-4 transition-colors ${
                          n.is_read
                            ? 'bg-transparent'
                            : 'bg-zinc-100/70 dark:bg-zinc-900/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4">
                          <p className="font-semibold text-zinc-950 dark:text-zinc-100 text-sm">{n.title}</p>
                          <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400">
                            {formatDateTime(n.created_at)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{n.message}</p>
                      </div>
                    ))
                  )}
                </LuxuryCard>
              </FadeSection>
            )}

            {activeTab === 'settings' && (
              <FadeSection key="settings" className="max-w-xl space-y-6">
                <div>
                  <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                    Account Settings
                  </RevealText>
                  <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Update your contact details or change your password.
                  </RevealText>
                </div>

                {settingsFeedback && (
                  <div
                    className={`rounded-lg border px-4 py-3 text-sm ${
                      settingsFeedback.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
                    }`}
                  >
                    {settingsFeedback.text}
                  </div>
                )}

                <LuxuryCard className="p-6">
                  <form onSubmit={handleUpdateSettings} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Full Name</label>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Phone</label>
                      <input
                        type="tel"
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div className="border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
                      <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-3">
                        Change Password (leave blank to keep current)
                      </p>
                      <div className="space-y-3">
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="Current password"
                          className={inputCls}
                        />
                        <input
                          type="password"
                          minLength={8}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="New password (min 8 characters)"
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      Save Changes
                    </button>
                  </form>
                </LuxuryCard>
              </FadeSection>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
